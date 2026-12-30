/**
 * Exercise engine without Vue: frame → isotropic coordinates → 1€ filter → metrics → u → state machine → level.
 * Works the same with a live source and with a recorded session (replay gives the same results).
 */
import { normalize } from '@/model/calibration'
import { FINGERS, mergeConfig, OPPOSED_FINGERS, type Finger, type ModelConfig, type OpposedFinger } from '@/model/config'
import { toIsotropic, type Vec3 } from '@/model/coords'
import { levelThresholds, Staircase } from '@/model/adaptation'
import { ExerciseFsm, type FsmEvent, type FsmState, type RepetitionRecord } from '@/model/exerciseFsm'
import { HandFilter } from '@/model/handFilter'
import { isolationIndex, movedFingers } from '@/model/isolation'
import { computeFrameMetrics, type FrameMetrics } from '@/model/metrics'
import { amplitude, mean } from '@/model/temporal'
import type { HandFrame, Handedness, TrackingMode } from '@/types/landmarks'
import type { CalibrationRanges, ControlMetric, ExerciseSettings, StoredRange } from '@/types/exercise'
import { metricValue, type ExerciseDefinition } from './definitions'
import { pointingFinger } from './pointer'
import { handReach, type Reach } from './reach'
import { tipIndex } from '@/model/coords'
import { t } from '@/i18n'

/** Hint for the patient */
export type HintId = 'handLost' | 'edgeOn' | 'unavailable' | 'rest' | 'straightFinger'

/** Hint texts in the UI language (evaluated on access) */
export const HINT_TEXTS: Record<HintId, string> = {
  get handLost() {
    return t('hints.handLost')
  },
  get edgeOn() {
    return t('hints.edgeOn')
  },
  get unavailable() {
    return t('hints.unavailable')
  },
  get rest() {
    return t('hints.rest')
  },
  get straightFinger() {
    return t('hints.straightFinger')
  },
}

/**
 * The game determines which key is under the fingertip and whether it is correct (pointing exercise).
 * Coordinates are screen fractions 0..1 taking mirroring into account.
 */
export interface PointerJudge {
  hitTest(x: number, y: number): string | null
  isCorrect(key: string): boolean
}

/** Pointer: straight finger, tip on screen, press depth */
export interface PointerFeedback {
  finger: OpposedFinger
  x: number
  y: number
  /** Key under the fingertip */
  hover: string | null
  /** Key fixed at the start of the press */
  locked: string | null
  /** Fill of the key under the finger (share of hold time on the correct digit), 0..1 */
  progress: number
  /** Wrongly pressed key (on the failure frame) */
  wrong: string | null
}

/** Repetition together with the target finger and joint angles at the moment of maximum u */
export interface EngineRepetition extends RepetitionRecord {
  target: Finger | null
  metric: ControlMetric
  /** Joint angles (rad) in the frame with maximum u */
  peakJoints: Record<Finger, number[]> | null
  /** The game helped to complete the repetition; undefined — the game gives no help */
  assisted?: boolean
  /** Palm height per frame, fraction of the frame height (only games with movements in all directions) */
  y?: number[]
}

/** Result of a repetition determined by the game */
export interface GameOutcomeOptions {
  /** Successful with the help of the game: counts as a success but does not raise the level */
  assisted?: boolean
}

/** Feedback for the game (without landmarks) */
export interface EngineFeedback {
  /** Palm centre in screen coordinates 0..1 (mirroring applied); null — no hand */
  handPos: { x: number; y: number } | null
  /** Opposition: touching another finger (error) */
  wrongFinger: Finger | null
  /** Isolated movements: fingers that moved together with the target one */
  movedFingers: Finger[]
  /** The patient's hand in the frame (left/right); null — no hand */
  handedness?: Handedness | null
  /**
   * Side of the screen (mirroring applied) where the thumb is, from the knuckles of the index and little
   * fingers; null — no hand or the hand is edge-on. Does not depend on whether the palm or the back of the
   * hand faces the camera.
   */
  thumbSide?: 'left' | 'right' | null
  /** Pointing exercise: the pointing finger; null — no straight finger */
  pointer?: PointerFeedback | null
  /**
   * Position control: 21 hand points in screen fractions (mirrored) for showing the hand in the game.
   * Only for display in the browser, never included in reports.
   */
  hand?: { x: number; y: number }[] | null
  /** Vertical position control: the interval occupied by the hand on the scale of u; null — no hand */
  reach?: Reach | null
}

export interface EngineUpdate {
  t: number
  u: number
  state: FsmState
  level: number
  events: FsmEvent[]
  hint: HintId | null
  feedback: EngineFeedback
}

export interface EngineOptions {
  settings: ExerciseSettings
  /** Partial override of model parameters (filter, state machine thresholds, etc.) */
  config?: Parameters<typeof mergeConfig>[0]
  startLevel: number
  target?: Finger | null
  /** Mirroring on screen (for handPos) */
  mirrored?: boolean
}

/** Frame statistics of the series */
export interface FrameStatsSummary {
  frames: number
  handFrames: number
  firstTs: number | null
  lastTs: number | null
  mode: TrackingMode
  /** Active working time (without pauses), s */
  activeS: number
  /** Part of it with the helper switched on, s */
  helperS: number
}

export class ExerciseEngine {
  readonly config: ModelConfig
  readonly fsm: ExerciseFsm
  readonly staircase: Staircase
  readonly startLevel: number
  readonly repetitions: EngineRepetition[] = []

  private readonly filter: HandFilter
  private _target: Finger | null
  private lastMetrics: FrameMetrics | null = null
  private lastHandT: number | null = null
  private edgeOnSince: number | null = null
  private restSuggested = false
  private peak: { u: number; joints: Record<Finger, number[]> } | null = null
  private prevT: number | null = null
  // pointing with a straight finger
  private readonly pointerMode: boolean
  /** Correct key under the finger and the time since the finger has been on it */
  private dwell: { key: string; since: number } | null = null
  private judge: PointerJudge | null = null
  private lockedKey: string | null = null
  private lockedFinger: OpposedFinger | null = null
  private noPointer = false
  // position control: frames since the previous game result
  private posSamples: { t: number[]; x: number[]; y: number[]; u: number[]; ts: number | null; paused: boolean } = {
    t: [],
    x: [],
    y: [],
    u: [],
    ts: null,
    paused: false,
  }
  private lastT = 0
  private helper = false
  private readonly stats: FrameStatsSummary = {
    frames: 0,
    handFrames: 0,
    firstTs: null,
    lastTs: null,
    mode: 'local',
    activeS: 0,
    helperS: 0,
  }

  constructor(
    readonly definition: ExerciseDefinition,
    readonly calibration: CalibrationRanges,
    private readonly options: EngineOptions,
  ) {
    const s = options.settings
    const d = definition.config
    this.config = mergeConfig({
      ...d,
      ...options.config,
      fsm: { ...d?.fsm, ...options.config?.fsm },
      levels: { ...s.levels, ...d?.levels, ...options.config?.levels },
      isolationMin: { ...s.isolationMin, ...options.config?.isolationMin },
      calibration: { ...options.config?.calibration, dxMin: { ...s.dxMin, ...options.config?.calibration?.dxMin } },
    })
    this.pointerMode = definition.control === 'pointer'
    this.filter = new HandFilter(this.config.filter, this.config.fsm.tLost)
    this.staircase = new Staircase(options.startLevel, this.config.levels)
    this.startLevel = this.staircase.level
    this.fsm = new ExerciseFsm(this.config.fsm, () => levelThresholds(this.staircase.level, this.config.levels))
    this._target = options.target ?? definition.defaultTarget
  }

  get target(): Finger | null {
    return this._target
  }

  /** Current control metric */
  get metric(): ControlMetric {
    return this.definition.metric(this._target)
  }

  get level(): number {
    return this.staircase.level
  }

  /** The exercise is unavailable for the current metric (range too small or no calibration) */
  get unavailable(): boolean {
    const r = this.calibration[this.metric]
    return !r || r.unavailable
  }

  /**
   * Position control: the game determines the repetition result (ball hit — success, missed — failure).
   * A repetition covers the frames since the previous result; A_m is the range of palm movement during that time.
   * A success with help leaves the level as it is and does not count towards the two in a row needed to raise it.
   * @returns success/fail and repetitionEnd events
   */
  gameOutcome(success: boolean, { assisted }: GameOutcomeOptions = {}): FsmEvent[] {
    if (this.fsm.state === 'Paused') return []
    const t = this.lastT
    const last: EngineRepetition | undefined = this.repetitions[this.repetitions.length - 1]
    // several results of one movement (between two camera frames) share its samples
    const s =
      this.definition.allDirections && this.posSamples.t.length === 0 && last?.te === t
        ? { ...this.posSamples, ts: last.ts, t: last.t, x: last.x, u: last.u, y: last.y ?? [] }
        : this.posSamples
    const level = this.staircase.level
    const record: RepetitionRecord = {
      ts: s.ts ?? t,
      tm: success ? t : null,
      te: t,
      success,
      level,
      thresholds: levelThresholds(level, this.config.levels),
      holdTime: 0,
      t: s.t,
      x: s.x,
      u: s.u,
      Phi: null,
      pausedBefore: s.paused,
    }
    this.posSamples = { t: [], x: [], y: [], u: [], ts: t, paused: false }
    if (!(success && assisted)) this.staircase.record(success)
    this.repetitions.push({ ...record, target: null, metric: this.metric, peakJoints: null, assisted, ...(this.definition.allDirections ? { y: s.y } : {}) })
    this.restSuggested = this.checkFatigue()
    return [{ type: success ? 'success' : 'fail', t }, { type: 'repetitionEnd', t, record }]
  }

  /** The game switched its helper on or off */
  setHelper(on: boolean): void {
    this.helper = on
  }

  /** Pointing game: which key is under the finger and whether it is correct */
  setPointerJudge(judge: PointerJudge | null): void {
    this.judge = judge
  }

  /** Changing the target finger between repetitions (piano) */
  setTarget(k: Finger | null): void {
    if (k === this._target) return
    this._target = k
    // the unfinished attempt concerned a different finger
    if (this.fsm.attempt) this.fsm.cancelAttempt()
    this.peak = null
  }

  /** Processing of one frame from the landmark source */
  process(frame: HandFrame): EngineUpdate {
    const t = frame.timestamp / 1000
    this.stats.frames++
    this.stats.firstTs ??= frame.timestamp
    this.stats.lastTs = frame.timestamp
    this.stats.mode = frame.source

    let P: Vec3[] | null = null
    if (frame.landmarks && frame.width > 0 && frame.height > 0) {
      P = this.filter.update(toIsotropic(frame.landmarks, frame.width, frame.height), t)
    } else {
      this.filter.update(null, t)
    }
    const m = P ? computeFrameMetrics(P, this.config.eps) : null
    const handPresent = m !== null
    if (handPresent) {
      this.stats.handFrames++
      this.lastHandT = t
    }
    this.lastMetrics = m

    const range = this.calibration[this.metric]
    const feedback: EngineFeedback = {
      handPos: P ? this.handPos(P, frame.width, frame.height) : null,
      wrongFinger: null,
      movedFingers: [],
      handedness: P ? frame.handedness : null,
      thumbSide: P ? this.thumbSide(P) : null,
    }

    let x: number | undefined
    let u = 0
    let isolationOk: boolean | undefined
    if (this.pointerMode) {
      ;({ x, u, isolationOk } = this.pointerStep(t, P, m, frame, feedback))
    } else if (this.definition.control === 'position') {
      const vertical = this.metric === 'Y'
      const pos = feedback.handPos
      x = pos ? (vertical ? 1 - pos.y : pos.x) : undefined
      u = x !== undefined && range ? normalize(x, range) : 0
      if (vertical) feedback.reach = P && x !== undefined && range ? this.reach(P, x, frame.height, range) : null
      else feedback.hand = P ? this.screenPoints(P, frame.width, frame.height) : null
      if (x !== undefined) {
        const s = this.posSamples
        s.ts ??= t
        s.t.push(t)
        s.x.push(x)
        s.y.push(1 - pos!.y)
        s.u.push(u)
      }
    } else {
      x = m ? metricValue(m, this.metric) : undefined
      u = m && range && !range.unavailable && x !== undefined ? normalize(x, range) : 0
      if (m) isolationOk = this.extraCondition(m, feedback)
    }

    if (this.prevT !== null && this.fsm.state !== 'Paused') {
      const dt = Math.min(0.5, Math.max(0, t - this.prevT))
      this.stats.activeS += dt
      if (this.helper) this.stats.helperS += dt
    }
    this.prevT = t

    this.lastT = t
    // position control: the state machine only watches for pauses (u = 0 — it does not start attempts)
    const fsmU = this.definition.control === 'position' ? 0 : u
    let events = [...this.fsm.step({ t, u: fsmU, handPresent, isolationOk, x, Phi: m?.Phi })]
    if (this.pointerMode) events = this.afterPointerEvents(events, feedback)

    // joint angles at the moment of maximum u of the current attempt
    if (m && this.fsm.attempt && (!this.peak || u > this.peak.u)) {
      this.peak = { u, joints: m.joints }
    }

    for (const e of events) {
      if (e.type === 'moveStart') this.peak = m ? { u, joints: m.joints } : null
      if (e.type === 'success' || e.type === 'fail') this.staircase.record(e.type === 'success')
      if (e.type === 'paused') {
        this.peak = null
        this.posSamples.paused = true
      }
      if (e.type === 'repetitionEnd') {
        const target = this.pointerMode ? this.lockedFinger : this._target
        this.repetitions.push({ ...e.record, target, metric: this.metric, peakJoints: this.peak?.joints ?? null })
        this.peak = null
        this.restSuggested = this.checkFatigue()
      }
    }

    return {
      t,
      u,
      state: this.fsm.state,
      level: this.staircase.level,
      events,
      hint: this.hint(t, m),
      feedback,
    }
  }

  /**
   * Pointing: the pointing finger and its tip on screen. A press is holding the finger on the next
   * correct digit for dwellS seconds: u = t_hold / dwellS. Finger left the key — the countdown restarts from zero,
   * and the started attempt is cancelled. Wrong digits are not pressed.
   */
  private pointerStep(
    t: number,
    P: Vec3[] | null,
    m: FrameMetrics | null,
    frame: HandFrame,
    fb: EngineFeedback,
  ): { x: number | undefined; u: number; isolationOk: boolean | undefined } {
    const finger = m ? pointingFinger(m.Phi, this.config.pointer.straightMax) : null
    this.noPointer = !!m && finger === null
    const state = this.fsm.state
    if (!P || !m || finger === null) {
      fb.pointer = null
      this.dwell = null
      // the finger was bent or the hand disappeared — the press is cancelled
      if (finger === null && this.fsm.attempt && state !== 'Returning') this.cancelPointerAttempt()
      return { x: undefined, u: 0, isolationOk: undefined }
    }
    const tip = P[tipIndex(finger)]
    const sx = tip.x / frame.width
    const pos = { x: this.options.mirrored === false ? sx : 1 - sx, y: tip.y / frame.height }
    const hover = this.judge?.hitTest(pos.x, pos.y) ?? null

    // after counting, the finger must leave the key (or the countdown starts after the repetition ends)
    const target = state !== 'Returning' && hover !== null && this.judge?.isCorrect(hover) ? hover : null
    if (target === null) this.dwell = null
    else if (this.dwell?.key !== target) this.dwell = { key: target, since: t }
    const u = this.dwell ? Math.min(1, (t - this.dwell.since) / this.config.pointer.dwellS) : 0

    fb.pointer = { finger, ...pos, hover, locked: this.lockedKey, progress: u, wrong: null }

    const { thetaR, hysteresis: h } = this.config.fsm
    if ((state === 'Moving' || state === 'Holding') && u < thetaR - h) this.cancelPointerAttempt()
    return { x: undefined, u, isolationOk: undefined }
  }

  /** The start of a press fixes the key; a press outside the keys is not considered an attempt */
  private afterPointerEvents(events: FsmEvent[], fb: EngineFeedback): FsmEvent[] {
    if (events.some((e) => e.type === 'repetitionEnd')) this.lockedKey = null
    if (!events.some((e) => e.type === 'moveStart')) return events
    const key = fb.pointer?.hover ?? null
    if (key === null) {
      this.cancelPointerAttempt()
      return events.filter((e) => e.type !== 'moveStart')
    }
    this.lockedKey = key
    this.lockedFinger = fb.pointer?.finger ?? null
    if (fb.pointer) fb.pointer.locked = key
    return events
  }

  private cancelPointerAttempt() {
    this.fsm.cancelAttempt()
    this.dwell = null
    this.lockedKey = null
    this.peak = null
  }

  /** Frame statistics for the report */
  frameStats(): FrameStatsSummary {
    return { ...this.stats }
  }

  /** Extra condition for the transition to "Holding" and feedback for the game */
  private extraCondition(m: FrameMetrics, fb: EngineFeedback): boolean | undefined {
    const k = this._target
    if (this.definition.id === 'opposition' && k && k !== 1) {
      // d_k of the target finger is the smallest among d_2..d_5
      let best: OpposedFinger = 2
      for (const j of OPPOSED_FINGERS) if (m.d[j] < m.d[best]) best = j
      if (best !== k) {
        const r = this.calibration[`d${best}`]
        const thetaG = levelThresholds(this.staircase.level, this.config.levels).thetaG
        if (r && !r.unavailable && normalize(m.d[best], r) >= thetaG) fb.wrongFinger = best
      }
      return best === k
    }
    if (this.definition.id === 'isolatedFinger' && k) {
      const att = this.fsm.attempt
      if (!att?.Phi) return true
      // ΔΦ_j — range of Φ_j from the start of the repetition to the current frame
      const delta = {} as Record<Finger, number>
      for (const j of [1, 2, 3, 4, 5] as Finger[]) {
        const series = att.Phi[j]
        let lo = m.Phi[j]
        let hi = m.Phi[j]
        for (const v of series) {
          if (v < lo) lo = v
          if (v > hi) hi = v
        }
        delta[j] = hi - lo
      }
      fb.movedFingers = movedFingers(k, delta, this.config.movedFingerRatio, this.config.isolationEps)
      return isolationIndex(k, delta, this.config.isolationEps) >= this.config.isolationMin[k]
    }
    return undefined
  }

  /** Hand points in screen fractions (mirrored) */
  private screenPoints(P: Vec3[], W: number, H: number): { x: number; y: number }[] {
    const mirrored = this.options.mirrored !== false
    return P.map((p) => ({ x: mirrored ? 1 - p.x / W : p.x / W, y: p.y / H }))
  }

  /** Interval from the lowest to the highest fingertip including the palm centre, on the scale of u */
  private reach(P: Vec3[], center: number, H: number, range: StoredRange): Reach {
    const { top, bottom } = handReach(center, FINGERS.map((k) => 1 - P[tipIndex(k)].y / H))
    return { top: normalize(top, range), bottom: normalize(bottom, range) }
  }

  private thumbSide(P: Vec3[]): 'left' | 'right' | null {
    // index MCP (5) is on the thumb side of the palm, little MCP (17) on the opposite side
    const dx = P[5].x - P[17].x
    // nearly edge-on: the side cannot be told reliably
    if (Math.abs(dx) < 0.25 * this.scaleOf(P)) return null
    const thumbOnRightInFrame = dx > 0
    const mirrored = this.options.mirrored !== false
    return thumbOnRightInFrame !== mirrored ? 'right' : 'left'
  }

  /** Hand scale s = ‖P9 − P0‖ in the image plane (isotropic pixels) */
  private scaleOf(P: Vec3[]): number {
    return Math.hypot(P[9].x - P[0].x, P[9].y - P[0].y)
  }

  private handPos(P: Vec3[], W: number, H: number): { x: number; y: number } {
    const idx = [0, 5, 9, 13, 17]
    const x = idx.reduce((a, i) => a + P[i].x, 0) / idx.length / W
    const y = idx.reduce((a, i) => a + P[i].y, 0) / idx.length / H
    return { x: this.options.mirrored === false ? x : 1 - x, y }
  }

  private hint(t: number, m: FrameMetrics | null): HintId | null {
    const h = this.config.hints
    if (m && this.noPointer) return 'straightFinger'
    if (!m) {
      if (this.lastHandT === null || t - this.lastHandT > h.handLostHintS) return 'handLost'
    }
    if (m && m.palmWidthRatio < h.palmWidthRatioMin) {
      this.edgeOnSince ??= t
      if (t - this.edgeOnSince >= h.edgeOnHoldS) return 'edgeOn'
    } else if (m) {
      this.edgeOnSince = null
    }
    if (this.unavailable) return 'unavailable'
    if (this.restSuggested) return 'rest'
    return null
  }

  /** Noticeable drop of the success share and the mean amplitude towards the end of the series */
  private checkFatigue(): boolean {
    const h = this.config.hints
    const n = h.fatigueWindow
    const reps = this.repetitions
    if (reps.length < 2 * n) return false
    const first = reps.slice(0, n)
    const last = reps.slice(-n)
    const rate = (rs: EngineRepetition[]) => rs.filter((r) => r.success).length / rs.length
    const amp = (rs: EngineRepetition[]) => mean(rs.map((r) => amplitude(r.x) ?? 0)) ?? 0
    const a0 = amp(first)
    const successDrop = rate(first) - rate(last) >= h.fatigueSuccessDrop
    const ampDrop = a0 > 0 && (a0 - amp(last)) / a0 >= h.fatigueAmplitudeDrop
    return successDrop && ampDrop
  }
}
