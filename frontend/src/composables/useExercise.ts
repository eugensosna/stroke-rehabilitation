/**
 * Exercise composable (task 3.3): frame source → filter → metrics → u → state machine → level.
 * The game receives only u, the state machine state, hints and events — no landmarks.
 */
import { computed, getCurrentInstance, onUnmounted, readonly, ref, shallowRef } from 'vue'
import { ExerciseEngine, HINT_TEXTS, type EngineFeedback, type GameOutcomeOptions, type HintId, type PointerJudge } from '@/exercises/engine'
import { buildSeriesReport } from '@/exercises/report'
import type { ExerciseDefinition } from '@/exercises/definitions'
import { rollRange, rollSign } from '@/exercises/calibration'
import { thetaG } from '@/model/adaptation'
import type { Finger } from '@/model/config'
import type { FsmEvent, FsmEventType, FsmState } from '@/model/exerciseFsm'
import { isConsentRequired } from '@/services/privacy_service'
import { ExerciseService } from '@/services/exercise_service'
import type { CalibrationRanges, EndReason, ExerciseSettings, PlayingHand, SeriesRecord, SeriesReport } from '@/types/exercise'
import type { SaveStatus } from '@/types/game'
import type { HandFrame } from '@/types/landmarks'
import { isGuest } from '@/services/mock_adapter'
import { t } from '@/i18n'
import { browserHasRussian, redirectToWarship, warshipDue, WARSHIP_REDIRECT_DELAY_MS } from '@/utils/warship'


/** The server accepts at most this many repetitions in a report (ExercisePayloads.MAX_REPETITIONS) */
const MAX_REPETITIONS = 1000

/** Events for the game: state machine events and series completion */
export type ExerciseEventType = FsmEventType | 'seriesComplete'
export type ExerciseEvent = FsmEvent | { type: 'seriesComplete'; t: number }

export interface ExerciseSource {
  onFrame(cb: (frame: HandFrame) => void): () => void
}

export interface UseExerciseOptions {
  startLevel: number
  target?: Finger | null
  /** Points for a successful repetition: base + bonus·L */
  scoreBase?: number
  scoreLevelBonus?: number
}

export function useExercise(
  definition: ExerciseDefinition,
  ranges: CalibrationRanges,
  settings: ExerciseSettings,
  source: ExerciseSource,
  options: UseExerciseOptions,
) {
  let calibration = ranges
  let sign: 1 | -1 = 1
  const engine = shallowRef(createEngine(options.startLevel, options.target))
  const u = ref(0)
  /** Time (performance.now(), ms) of the latest u value — for interpolation in the game */
  const uTime = ref(0)
  const state = ref<FsmState>('Waiting')
  const level = ref(engine.value.level)
  const repetitions = ref(0)
  const successes = ref(0)
  const score = ref(0)
  const hintId = ref<HintId | null>(null)
  const feedback = shallowRef<EngineFeedback>({ handPos: null, wrongFinger: null, movedFingers: [] })
  const finished = ref(false)
  const running = ref(false)
  const target = ref<Finger | null>(engine.value.target)
  const saveStatus = ref<SaveStatus | null>(null)
  /** The series was not saved because the user has not given consent */
  const consentRequired = ref(false)
  const savedRecord = shallowRef<SeriesRecord | null>(null)

  const total = computed(() => (definition.untilCleared ? MAX_REPETITIONS : settings.repetitionsPerSeries))
  /** Bricks on the field of a game that lasts until the field is cleared */
  const field = ref<{ cleared: number; total: number } | null>(null)
  const hint = computed(() => (hintId.value ? { id: hintId.value, text: HINT_TEXTS[hintId.value] } : null))

  const listeners = new Map<ExerciseEventType, Set<(e: ExerciseEvent) => void>>()
  let startedAt = new Date()
  let playingHand: PlayingHand | null = null
  let endReason: EndReason = 'completed'
  let pointerJudge: PointerJudge | null = null
  let seriesStartT: number | null = null
  let warshipChecked = false
  let warshipTimer: ReturnType<typeof setTimeout> | null = null
  let unmounted = false

  function createEngine(startLevel: number, target: Finger | null | undefined) {
    return new ExerciseEngine(definition, calibration, { settings, startLevel, target, rollSign: sign })
  }

  /** Subscribe to an event; returns an unsubscribe function */
  function on(type: ExerciseEventType, cb: (e: ExerciseEvent) => void): () => void {
    if (!listeners.has(type)) listeners.set(type, new Set())
    listeners.get(type)!.add(cb)
    return () => listeners.get(type)?.delete(cb)
  }

  function emit(e: ExerciseEvent) {
    listeners.get(e.type)?.forEach((cb) => cb(e))
  }

  function handleFrame(frame: HandFrame) {
    if (!running.value || finished.value) return
    seriesStartT ??= frame.timestamp / 1000
    const upd = engine.value.process(frame)
    u.value = upd.u
    uTime.value = frame.timestamp
    state.value = upd.state
    level.value = upd.level
    hintId.value = upd.hint
    feedback.value = upd.feedback
    applyEvents(upd.events, upd.t)
  }

  /** Points, counters and events for the game; series completion */
  function applyEvents(events: FsmEvent[], t: number, points = true) {
    for (const e of events) {
      if (e.type === 'success') {
        successes.value++
        // a failed attempt does not reduce points; points depend on the level at which the attempt was made
        if (points) score.value += (options.scoreBase ?? 10) + (options.scoreLevelBonus ?? 2) * level.value
      }
      if (e.type === 'repetitionEnd') repetitions.value = engine.value.repetitions.length
      emit(e)
      // Russian-language browsers play one repetition, see its result and then go to the Warship page
      if (e.type === 'repetitionEnd' && !warshipChecked && browserHasRussian()) {
        warshipChecked = true
        void warshipDue().then((due) => {
          if (due && !unmounted) warshipTimer = setTimeout(redirectToWarship, WARSHIP_REDIRECT_DELAY_MS)
        })
      }
    }
    level.value = engine.value.level
    if (repetitions.value >= total.value && !finished.value) {
      finished.value = true
      running.value = false
      emit({ type: 'seriesComplete', t })
    }
  }

  /** Position control: the game reports the repetition result (ball hit / missed) */
  function reportOutcome(success: boolean, options: GameOutcomeOptions = {}) {
    if (!running.value || finished.value) return
    const events = engine.value.gameOutcome(success, options)
    if (events.length) applyEvents(events, events[0].t, options.points)
  }

  /** Game control: the next repetition begins */
  function beginRepetition() {
    if (running.value) engine.value.beginRepetition()
  }

  /** The game reports its field; a cleared field completes the series */
  function setField(cleared: number, fieldTotal: number) {
    field.value = { cleared, total: fieldTotal }
    if (running.value && cleared >= fieldTotal) finish('completed')
  }

  const off = source.onFrame(handleFrame)

  function start() {
    startedAt = new Date()
    endReason = 'completed'
    running.value = true
  }

  /** New series from the current level */
  function restart() {
    const lastLevel = engine.value.level
    engine.value = createEngine(lastLevel, target.value)
    engine.value.setPointerJudge(pointerJudge)
    u.value = 0
    state.value = 'Waiting'
    level.value = engine.value.level
    repetitions.value = 0
    successes.value = 0
    score.value = 0
    hintId.value = null
    finished.value = false
    saveStatus.value = null
    savedRecord.value = null
    seriesStartT = null
    start()
  }

  /** Finish the series early (the "Finish" button or the game itself) */
  function finish(reason: EndReason = 'stopped') {
    if (finished.value) return
    endReason = reason
    engine.value.fsm.cancelAttempt()
    finished.value = true
    running.value = false
    emit({ type: 'seriesComplete', t: performance.now() / 1000 })
  }

  /** Pointing game: which key is under the finger and whether it is correct */
  function setPointerJudge(judge: PointerJudge | null) {
    pointerJudge = judge
    engine.value.setPointerJudge(judge)
  }

  /** The game switched its helper on or off */
  function setHelper(on: boolean) {
    engine.value.setHelper(on)
  }

  /** The hand the next series is played with (for the report) */
  function setPlayingHand(hand: PlayingHand | null) {
    playingHand = hand
    if (definition.kind !== 'roll' || !hand || running.value) return
    // the rotation has a range for each hand
    const direction = settings.rollDirection ?? 'inward'
    calibration = { ...ranges, R: rollRange(ranges, hand, direction) }
    sign = rollSign(hand, direction)
    engine.value = createEngine(engine.value.level, target.value)
  }

  function setTarget(k: Finger | null) {
    engine.value.setTarget(k)
    target.value = engine.value.target
  }

  /** Series report as in table 2.2 */
  function report(): SeriesReport {
    const e = engine.value
    return buildSeriesReport({
      definition,
      repetitions: e.repetitions,
      calibration,
      startLevel: e.startLevel,
      endLevel: e.level,
      startedAt,
      seriesStartT: seriesStartT ?? 0,
      frameStats: e.frameStats(),
      isolationEps: e.config.isolationEps,
      playingHand,
      endReason,
    })
  }

  /** Saving the report on the server with localised status messages */
  async function save(): Promise<SeriesRecord | null> {
    const r = report()
    if (r.attempts === 0) {
      saveStatus.value = { type: 'info', text: t('exercise.save.nothing') }
      return null
    }
    saveStatus.value = { type: 'info', text: t('exercise.save.saving') }
    consentRequired.value = false
    try {
      const saved = await ExerciseService.saveSeries(r)
      savedRecord.value = saved
      saveStatus.value = isGuest()
        ? { type: 'success', text: t('exercise.save.savedLocal') }
        : { type: 'success', text: t('exercise.save.saved') }
      return saved
    } catch (err) {
      console.error('Failed to save the series', err)
      consentRequired.value = isConsentRequired(err)
      saveStatus.value = { type: 'error', text: t(consentRequired.value ? 'exercise.save.consent' : 'exercise.save.error') }
      return null
    }
  }

  if (getCurrentInstance()) {
    onUnmounted(off)
    // the user left the game before the delay ran out
    onUnmounted(() => {
      unmounted = true
      if (warshipTimer) clearTimeout(warshipTimer)
    })
  }

  return {
    u: readonly(u),
    uTime: readonly(uTime),
    state: readonly(state),
    level: readonly(level),
    repetitions: readonly(repetitions),
    successes: readonly(successes),
    total,
    field: readonly(field),
    score: readonly(score),
    hint,
    feedback,
    finished: readonly(finished),
    running: readonly(running),
    target: readonly(target),
    saveStatus,
    consentRequired: readonly(consentRequired),
    savedRecord,
    definition,
    on,
    start,
    restart,
    finish,
    setTarget,
    setPlayingHand,
    setHelper,
    setPointerJudge,
    reportOutcome,
    beginRepetition,
    setField,
    report,
    save,
    /** Goal threshold of the current level (to display the goal in the game) */
    thetaG: computed(() => thetaG(level.value, engine.value.config.levels)),
    thetaR: computed(() => engine.value.config.fsm.thetaR),
  }
}

export type ExerciseApi = ReturnType<typeof useExercise>
