/**
 * Finite state machine of a game exercise (section "Exercise finite state machine", figure "State diagram").
 * No dependencies on Vue or the DOM.
 */
import type { Finger, FsmParams } from './config'
import type { LevelThresholds } from './adaptation'

/** State machine states: "Waiting", "Moving", "Holding", "Returning", "Paused" */
export type FsmState = 'Waiting' | 'Moving' | 'Holding' | 'Returning' | 'Paused'

/** Human-readable state names (for logs and debugging; the UI does not show them) */
export const FSM_STATE_LABELS: Record<FsmState, string> = {
  Waiting: 'Waiting',
  Moving: 'Moving',
  Holding: 'Holding',
  Returning: 'Returning',
  Paused: 'Paused',
}

/** State machine input for every frame */
export interface FsmInput {
  /** Frame timestamp, s */
  t: number
  /** u — normalised degree of movement completion (0 if there is no hand) */
  u: number
  /** Hand detected in the frame */
  handPresent: boolean
  /**
   * Extra condition for the transition to "Holding": I_k ≥ I_min,k for isolated movements
   * or "d_k of the target finger is the smallest" for opposition. Absent — the condition is met.
   */
  isolationOk?: boolean
  /** Value of the control metric x (not normalised) — for the amplitude A_m */
  x?: number
  /** Φ_j of all fingers — for the isolation I_k */
  Phi?: Record<Finger, number>
}

/** Record of one repetition */
export interface RepetitionRecord {
  /** t_m^s — start of the repetition, s */
  ts: number
  /** t_m — first time the goal was reached, s; null for a failed attempt without reaching the goal */
  tm: number | null
  /** t_m^e — end of the repetition, s */
  te: number
  /** Attempt result */
  success: boolean
  /** Difficulty level at which the attempt was made */
  level: number
  /** Thresholds in effect during the attempt */
  thresholds: LevelThresholds
  /** Hold time of the goal position (since the last entry into "Holding"), s */
  holdTime: number
  /** Frame timestamps of the repetition, s */
  t: number[]
  /** Control metric values per frame (for A_m) */
  x: number[]
  /** u values per frame */
  u: number[]
  /** Φ_j of all fingers per frame (for I_k); null if not provided */
  Phi: Record<Finger, number[]> | null
  /** Before this repetition (after the previous one) there was a pause because the hand was lost */
  pausedBefore: boolean
}

export type FsmEvent =
  | { type: 'moveStart'; t: number }
  | { type: 'goalReached'; t: number }
  | { type: 'goalLost'; t: number }
  | { type: 'success'; t: number }
  | { type: 'fail'; t: number }
  | { type: 'repetitionEnd'; t: number; record: RepetitionRecord }
  | { type: 'paused'; t: number }
  | { type: 'resumed'; t: number }

export type FsmEventType = FsmEvent['type']

/**
 * Exercise state machine.
 *
 * Transitions:
 * - Waiting → Moving: u > θ_r (time t_s);
 * - Moving → Holding: u ≥ θ_g and the extra condition (time t_m);
 * - Holding → Moving: u < θ_g − h (hysteresis);
 * - Holding, τ ≥ t_h: success → Returning;
 * - Moving, t − t_s ≥ T_max: failure → Returning;
 * - Returning → Waiting: u ≤ θ_r (time t_e), the repetition is complete;
 * - no hand for longer than t_lost: → Paused, the current attempt is cancelled; the hand is back → Waiting.
 */
export class ExerciseFsm {
  private _state: FsmState = 'Waiting'
  private lostSince: number | null = null
  private pauseFlag = false
  private current: RepetitionRecord | null = null
  private holdStart: number | null = null
  private holding = false
  private readonly _records: RepetitionRecord[] = []

  /**
   * @param params θ_r, h, t_lost
   * @param thresholds thresholds of the current level (θ_g, t_h, T_max); fixed at the start of an attempt
   */
  constructor(
    private readonly params: FsmParams,
    private readonly thresholds: () => LevelThresholds,
  ) {}

  get state(): FsmState {
    return this._state
  }

  /** Completed repetitions */
  get records(): readonly RepetitionRecord[] {
    return this._records
  }

  /** Current (unfinished) attempt */
  get attempt(): Readonly<RepetitionRecord> | null {
    return this.current
  }

  /** Current hold time τ, s */
  holdTau(t: number): number {
    return this._state === 'Holding' && this.holdStart !== null ? t - this.holdStart : 0
  }

  /** Processes a frame; returns the events that happened in this frame */
  step(input: FsmInput): FsmEvent[] {
    const events: FsmEvent[] = []
    const { t } = input

    if (!input.handPresent) {
      this.lostSince ??= t
      if (this._state !== 'Paused' && t - this.lostSince >= this.params.tLost) {
        this.cancelAttempt()
        this._state = 'Paused'
        this.pauseFlag = true
        events.push({ type: 'paused', t })
      }
      // short gaps do not update the state
      return events
    }
    this.lostSince = null

    if (this._state === 'Paused') {
      this._state = 'Waiting'
      events.push({ type: 'resumed', t })
      return events
    }

    const { u } = input
    const { thetaR, hysteresis: h } = this.params

    if (this.current) this.sample(this.current, input)

    switch (this._state) {
      case 'Waiting': {
        if (u > thetaR) {
          this.current = this.newRecord(input)
          this._state = 'Moving'
          events.push({ type: 'moveStart', t })
        }
        break
      }
      case 'Moving': {
        const rec = this.current as RepetitionRecord
        const th = rec.thresholds
        if (u >= th.thetaG && input.isolationOk !== false) {
          this._state = 'Holding'
          this.holdStart = t
          this.holding = true
          rec.tm ??= t
          events.push({ type: 'goalReached', t })
          // t_h = 0: no holding required
          if (th.tHold <= 0) this.finishAttempt(true, t, events)
        } else if (t - rec.ts >= th.tMax) {
          this.finishAttempt(false, t, events)
        }
        break
      }
      case 'Holding': {
        const rec = this.current as RepetitionRecord
        const th = rec.thresholds
        if (u < th.thetaG - h) {
          rec.holdTime = t - (this.holdStart as number)
          this.holding = false
          this.holdStart = null
          this._state = 'Moving'
          events.push({ type: 'goalLost', t })
          if (t - rec.ts >= th.tMax) this.finishAttempt(false, t, events)
        } else if (t - (this.holdStart as number) >= th.tHold) {
          this.finishAttempt(true, t, events)
        }
        break
      }
      case 'Returning': {
        const rec = this.current as RepetitionRecord
        // holding continues after counting until u leaves the hysteresis band
        if (this.holding && u < rec.thresholds.thetaG - h) this.stopHolding(t)
        if (u <= thetaR) {
          if (this.holding) this.stopHolding(t)
          rec.te = t
          this._records.push(rec)
          this.current = null
          this._state = 'Waiting'
          events.push({ type: 'repetitionEnd', t, record: rec })
        }
        break
      }
    }
    return events
  }

  /**
   * Immediate failure of the current attempt (Moving/Holding → Returning), e.g. a wrong digit was pressed.
   * @returns frame events (fail), empty if there is no attempt
   */
  forceFail(t: number): FsmEvent[] {
    if (!this.current || (this._state !== 'Moving' && this._state !== 'Holding')) return []
    const events: FsmEvent[] = []
    this.finishAttempt(false, t, events)
    return events
  }

  /** Cancel the current attempt (pause or leaving the exercise) */
  cancelAttempt(): void {
    this.current = null
    this.holdStart = null
    this.holding = false
    if (this._state !== 'Paused') this._state = 'Waiting'
  }

  private stopHolding(t: number) {
    const rec = this.current as RepetitionRecord
    if (this.holdStart !== null) rec.holdTime = t - this.holdStart
    this.holding = false
    this.holdStart = null
  }

  private finishAttempt(success: boolean, t: number, events: FsmEvent[]) {
    const rec = this.current as RepetitionRecord
    rec.success = success
    if (this.holdStart !== null) rec.holdTime = t - this.holdStart
    if (!success) {
      this.holding = false
      this.holdStart = null
    }
    this._state = 'Returning'
    events.push({ type: success ? 'success' : 'fail', t })
  }

  private newRecord(input: FsmInput): RepetitionRecord {
    const th = this.thresholds()
    const rec: RepetitionRecord = {
      ts: input.t,
      tm: null,
      te: input.t,
      success: false,
      level: th.level,
      thresholds: { ...th },
      holdTime: 0,
      t: [],
      x: [],
      u: [],
      Phi: input.Phi ? { 1: [], 2: [], 3: [], 4: [], 5: [] } : null,
      pausedBefore: this.pauseFlag,
    }
    this.pauseFlag = false
    this.sample(rec, input)
    return rec
  }

  private sample(rec: RepetitionRecord, input: FsmInput) {
    rec.t.push(input.t)
    rec.u.push(input.u)
    if (input.x !== undefined) rec.x.push(input.x)
    if (rec.Phi && input.Phi) {
      for (const k of [1, 2, 3, 4, 5] as Finger[]) rec.Phi[k].push(input.Phi[k])
    }
  }
}
