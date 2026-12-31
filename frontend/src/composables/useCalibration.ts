/**
 * Calibration (task 3.4): step-by-step recording of the control metrics and computing x_r, x_g.
 * Each step: preparation (countdown) → recording → result { xr, xg, unavailable }.
 */
import { computed, getCurrentInstance, onUnmounted, ref, shallowRef } from 'vue'
import {
  availableExercises,
  calibrationSteps,
  keepRollRanges,
  mergeShortCalibration,
  rollKey,
  ROTATE_REST_S,
  rotateRange,
  stepRange,
  type CalibrationStep,
  type RollSample,
} from '@/exercises/calibration'
import { mergeConfig, type DeepPartial, type ModelConfig } from '@/model/config'
import { toIsotropic } from '@/model/coords'
import { HandFilter } from '@/model/handFilter'
import { computeFrameMetrics, type FrameMetrics } from '@/model/metrics'
import { RollTracker } from '@/model/roll'
import type { CalibrationRanges, CalibrationRecord, ControlMetric, ExerciseId, PlayingHand, RangeKey, RollDirection, StoredRange } from '@/types/exercise'
import type { HandFrame } from '@/types/landmarks'

export type CalibrationPhase = 'ready' | 'prep' | 'record' | 'result' | 'done'

export interface StepResult {
  status: 'ok' | 'small' | 'noHand' | 'skipped'
  ranges: Partial<Record<RangeKey, StoredRange>>
}

export interface UseCalibrationOptions {
  kind: 'full' | 'short'
  /** For the short calibration — the exercises for which the maximum movement is recorded */
  exercises?: ExerciseId[]
  /** Previous calibration (metrics not calibrated now are taken from it) */
  previous?: CalibrationRecord | null
  /** Largest amplitudes of the previous session (model units) */
  previousAmplitudes?: Partial<Record<ControlMetric, number>>
  /** Direction of the rotation chosen by the specialist */
  rollDirection?: RollDirection
  config?: DeepPartial<ModelConfig>
}

/** Minimum share of frames with a hand while recording a step */
const MIN_HAND_SHARE = 0.5

export function useCalibration(
  source: { onFrame(cb: (frame: HandFrame) => void): () => void },
  options: UseCalibrationOptions,
) {
  const config = mergeConfig(options.config)
  const params = config.calibration
  const direction = options.rollDirection ?? 'inward'
  const steps = calibrationSteps(options.kind, options.exercises, direction)

  const index = ref(0)
  const phase = ref<CalibrationPhase>('ready')
  /** Seconds left until the end of preparation or recording */
  const remaining = ref(0)
  /** Recording progress 0..1 */
  const progress = ref(0)
  const results = ref<Record<string, StepResult>>({})
  const record = shallowRef<CalibrationRecord | null>(null)

  const step = computed<CalibrationStep>(() => steps[Math.min(index.value, steps.length - 1)])
  /** The first part of the rotation recording: the hand has to be still */
  const holdStill = computed(
    () => step.value.id === 'rotate' && phase.value === 'record' && progress.value * step.value.recordS! < ROTATE_REST_S,
  )
  const lastResult = computed(() => results.value[step.value.id] ?? null)

  const filter = new HandFilter(config.filter, config.fsm.tLost)
  const recorded = new Map<string, FrameMetrics[]>()
  // rotation of the hand; the hand itself is known from the labels of the frames
  const tracker = new RollTracker()
  let rolls: (RollSample & { hand: PlayingHand })[] = []
  let recordStart: number | null = null
  let frames = 0
  let handFrames = 0
  let timer: ReturnType<typeof setInterval> | null = null

  const off = source.onFrame((frame) => {
    const t = frame.timestamp / 1000
    const P =
      frame.landmarks && frame.width > 0
        ? filter.update(toIsotropic(frame.landmarks, frame.width, frame.height), t)
        : filter.update(null, t)
    if (phase.value !== 'record') return
    recordStart ??= t
    frames++
    const m = P ? computeFrameMetrics(P, config.eps) : null
    if (!m) return
    handFrames++
    recorded.get(step.value.id)?.push(m)
    if (step.value.id !== 'rotate') return
    const roll = tracker.update(P!)
    if (roll.reliable) rolls.push({ t: t - recordStart, angle: roll.angle!, hand: frame.handedness === 'Left' ? 'left' : 'right' })
  })

  function clearTimer() {
    if (timer !== null) clearInterval(timer)
    timer = null
  }

  function runPhase(next: 'prep' | 'record', seconds: number, done: () => void) {
    clearTimer()
    phase.value = next
    const end = performance.now() + seconds * 1000
    remaining.value = seconds
    progress.value = 0
    timer = setInterval(() => {
      const left = Math.max(0, end - performance.now()) / 1000
      remaining.value = Math.ceil(left)
      progress.value = 1 - left / seconds
      if (left <= 0) {
        clearTimer()
        done()
      }
    }, 100)
  }

  /** Start the current step: preparation with countdown, then recording */
  function begin() {
    const id = step.value.id
    runPhase('prep', params.prepS, () => {
      recorded.set(id, [])
      frames = 0
      handFrames = 0
      rolls = []
      tracker.reset()
      recordStart = null
      runPhase('record', step.value.recordS ?? params.recordS, finishStep)
    })
  }

  function finishStep() {
    const s = step.value
    const stepFrames = recorded.get(s.id) ?? []
    const rest = recorded.get('rest') ?? []
    const ranges: StepResult['ranges'] = {}
    let status: StepResult['status'] = 'ok'
    if (frames === 0 || handFrames / frames < MIN_HAND_SHARE) {
      status = 'noHand'
    } else if (s.id === 'rotate') {
      const hand = rolls.filter((r) => r.hand === 'left').length * 2 > rolls.length ? 'left' : 'right'
      const r = rolls.length / frames < MIN_HAND_SHARE ? null : rotateRange(rolls.filter((x) => x.hand === hand), hand, direction, params)
      if (r) ranges[rollKey(hand, direction)] = r
      status = !r ? 'noHand' : r.unavailable ? 'small' : 'ok'
    } else {
      for (const metric of s.metrics) {
        const r = stepRange(metric, rest, stepFrames, params)
        if (r) ranges[metric] = r
        if (!r || r.unavailable) status = 'small'
      }
    }
    results.value = { ...results.value, [s.id]: { status, ranges } }
    phase.value = 'result'
  }

  /** Repeat the current step */
  function retry() {
    clearTimer()
    recorded.delete(step.value.id)
    begin()
  }

  /** Skip the step (the exercise for its metric will be unavailable) */
  function skip() {
    clearTimer()
    results.value = { ...results.value, [step.value.id]: { status: 'skipped', ranges: {} } }
    next()
  }

  /** To the next step or the summary */
  function next() {
    clearTimer()
    if (index.value + 1 >= steps.length) {
      complete()
      return
    }
    index.value++
    phase.value = 'ready'
  }

  function complete() {
    const fresh: CalibrationRanges = {}
    for (const r of Object.values(results.value)) Object.assign(fresh, r.ranges)
    const ranges =
      options.kind === 'short'
        ? mergeShortCalibration(fresh, options.previous?.ranges ?? null, options.previousAmplitudes ?? {}, params)
        : keepRollRanges(fresh, options.previous?.ranges ?? null)
    record.value = { createdAt: new Date().toISOString(), kind: options.kind, ranges }
    phase.value = 'done'
  }

  const available = computed(() => (record.value ? availableExercises(record.value.ranges) : []))

  function dispose() {
    clearTimer()
    off()
  }

  if (getCurrentInstance()) onUnmounted(dispose)

  return {
    steps,
    index,
    step,
    phase,
    remaining,
    progress,
    holdStill,
    results,
    lastResult,
    record,
    available,
    begin,
    retry,
    skip,
    next,
    dispose,
  }
}
