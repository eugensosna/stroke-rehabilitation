/**
 * Calibration steps (section "Calibrating the metrics to the patient's hand") and range computation.
 * Without Vue: steps, metric recording and the x_r, x_g calculation are tested separately.
 */
import { calibrateRange, extendRange } from '@/model/calibration'
import type { CalibrationParams } from '@/model/config'
import type { FrameMetrics } from '@/model/metrics'
import type { CalibrationRanges, ControlMetric, ExerciseId, StoredRange } from '@/types/exercise'
import { EXERCISE_LIST, EXERCISES, exerciseMetrics, metricInfo, metricValue } from './definitions'
import { t } from '@/i18n'

export type CalibrationStepId =
  | 'rest'
  | 'openClose'
  | 'pinch'
  | 'touch3'
  | 'touch4'
  | 'touch5'
  | 'flex1'
  | 'flex2'
  | 'flex3'
  | 'flex4'
  | 'flex5'

export type CalibrationImage = 'rest' | 'openClose' | 'pinch' | 'touch' | 'flex'

export interface CalibrationStep {
  id: CalibrationStepId
  title: string
  /** Instruction in a large font */
  instruction: string
  /** Hand position diagram (src/assets/calibration/<image>.svg) */
  image: CalibrationImage
  /** Finger number for the diagram (highlighting) */
  finger?: number
  /** Metrics whose range is determined by the step */
  metrics: ControlMetric[]
}

/** Step with title and instruction in the UI language (getters are evaluated on access) */
function step(s: Omit<CalibrationStep, 'title' | 'instruction'>): CalibrationStep {
  return Object.defineProperties(s as CalibrationStep, {
    title: { get: () => t(`calibration.steps.${s.id}.title`), enumerable: true },
    instruction: { get: () => t(`calibration.steps.${s.id}.instruction`), enumerable: true },
  })
}

export const CALIBRATION_STEPS: CalibrationStep[] = [
  step({ id: 'rest', image: 'rest', metrics: [] }),
  step({ id: 'openClose', image: 'openClose', metrics: ['O'] }),
  step({ id: 'pinch', image: 'pinch', finger: 2, metrics: ['d2'] }),
  ...([3, 4, 5] as const).map((k) => step({ id: `touch${k}`, image: 'touch', finger: k, metrics: [`d${k}`] })),
  ...([1, 2, 3, 4, 5] as const).map((k) => step({ id: `flex${k}`, image: 'flex', finger: k, metrics: [`Phi${k}`] })),
]

/** Calibration step for a metric (Z, X and Y are not calibrated) */
const STEP_BY_METRIC: Partial<Record<ControlMetric, CalibrationStepId>> = {
  O: 'openClose',
  d2: 'pinch',
  d3: 'touch3',
  d4: 'touch4',
  d5: 'touch5',
  Phi1: 'flex1',
  Phi2: 'flex2',
  Phi3: 'flex3',
  Phi4: 'flex4',
  Phi5: 'flex5',
}

/**
 * Calibration steps: full — all steps; short — starting position and maximum movement
 * for the selected exercises.
 */
export function calibrationSteps(kind: 'full' | 'short', exercises: ExerciseId[] = []): CalibrationStep[] {
  // full — for all exercises of the app
  const ids = kind === 'full' ? EXERCISE_LIST.map((e) => e.id) : exercises
  const needed = new Set<CalibrationStepId>(['rest'])
  for (const id of ids) {
    for (const m of exerciseMetrics(EXERCISES[id])) {
      const step = STEP_BY_METRIC[m]
      if (step) needed.add(step)
    }
  }
  return CALIBRATION_STEPS.filter((s) => needed.has(s.id))
}

/** Δx_min of the metric: its own value or the value of its kind */
export function dxMinOf(metric: ControlMetric, params: Pick<CalibrationParams, 'dxMin' | 'dxMinByMetric'>): number {
  return params.dxMinByMetric?.[metric] ?? params.dxMin[metricInfo(metric).kind]
}

/** Availability for the current Δx_min: the specialist may have changed it after the calibration */
export function withCurrentDxMin(
  ranges: CalibrationRanges,
  params: Pick<CalibrationParams, 'dxMin' | 'dxMinByMetric'>,
): CalibrationRanges {
  const out: CalibrationRanges = {}
  for (const [m, r] of Object.entries(ranges) as [ControlMetric, StoredRange][]) {
    out[m] = STEP_BY_METRIC[m] ? { ...r, unavailable: Math.abs(r.xg - r.xr) < dxMinOf(m, params) } : r
  }
  return out
}

/** Metric values of the recorded frames */
export function sampleMetrics(frames: readonly FrameMetrics[], metrics: readonly ControlMetric[]): Record<string, number[]> {
  const out: Record<string, number[]> = {}
  for (const m of metrics) out[m] = frames.map((f) => metricValue(f, m))
  return out
}

/**
 * Metric range from the step recording together with the starting position recording
 * (5th and 95th percentiles; reversed for decreasing metrics).
 */
export function stepRange(
  metric: ControlMetric,
  restFrames: readonly FrameMetrics[],
  stepFrames: readonly FrameMetrics[],
  params: CalibrationParams,
): StoredRange | null {
  const { direction } = metricInfo(metric)
  const values = [...restFrames, ...stepFrames].map((f) => metricValue(f, metric))
  return calibrateRange(values, direction, dxMinOf(metric, params), params.pLow, params.pHigh)
}

/**
 * Short calibration ranges: new ranges are extended to the largest amplitudes
 * of the previous session; metrics that were not calibrated are taken from the previous calibration.
 */
export function mergeShortCalibration(
  fresh: CalibrationRanges,
  previous: CalibrationRanges | null,
  previousAmplitudes: Partial<Record<ControlMetric, number>>,
  params: CalibrationParams,
): CalibrationRanges {
  const out: CalibrationRanges = { ...(previous ?? {}) }
  for (const [metric, range] of Object.entries(fresh) as [ControlMetric, StoredRange][]) {
    out[metric] = extendRange(range, previousAmplitudes[metric], dxMinOf(metric, params))
  }
  return out
}

/** Exercises available after calibration (at least one control metric has a sufficient range) */
export function availableExercises(ranges: CalibrationRanges): ExerciseId[] {
  return (Object.keys(EXERCISES) as ExerciseId[]).filter((id) =>
    exerciseMetrics(EXERCISES[id]).some((m) => !STEP_BY_METRIC[m] || (ranges[m] && !ranges[m]!.unavailable)),
  )
}

/**
 * Default (averaged) control metric ranges — used until the patient has done
 * a calibration (calibration is only done on demand).
 *
 * x_r — relaxed hand, x_g — a moderate goal that is reachable even with limited mobility:
 *  - d_k (tip distance / s): relaxed hand ≈ 0.8…1.7 (increasing with k), goal — bring
 *    the tips to about a third of the initial distance;
 *  - O (openness): fist ≈ 0.8, relaxed hand ≈ 1.3…1.7, open ≈ 1.8;
 *  - Φ_k (total flexion, rad): relaxed finger ≈ 0.5…0.9, fist ≈ 4.5 (thumb ≈ 2.3);
 *    goal ≈ 2 rad (≈ 115° in total over three joints), for the thumb — 1 rad.
 * The values match the synthetic hand (src/dev/syntheticHand.ts); they should be refined experimentally.
 */
export const DEFAULT_CALIBRATION_RANGES: Readonly<Record<ControlMetric, StoredRange>> = {
  d2: { xr: 0.8, xg: 0.3, unavailable: false },
  d3: { xr: 1.2, xg: 0.4, unavailable: false },
  d4: { xr: 1.45, xg: 0.5, unavailable: false },
  d5: { xr: 1.65, xg: 0.6, unavailable: false },
  O: { xr: 1.1, xg: 1.75, unavailable: false },
  Phi1: { xr: 0.3, xg: 1.0, unavailable: false },
  Phi2: { xr: 0.6, xg: 2.0, unavailable: false },
  Phi3: { xr: 0.6, xg: 2.0, unavailable: false },
  Phi4: { xr: 0.6, xg: 2.0, unavailable: false },
  Phi5: { xr: 0.6, xg: 2.0, unavailable: false },
  // press — moving the hand towards the camera by 20 % of the distance (the visible size grows 1/0.8 = 1.25 times)
  Z: { xr: 0, xg: 0.2, unavailable: false },
  // paddle: the palm centre from 25 % to 75 % of the frame width covers the whole field
  X: { xr: 0.25, xg: 0.75, unavailable: false },
  // the same for the frame height
  Y: { xr: 0.25, xg: 0.75, unavailable: false },
}

/** Ranges for an exercise: the patient's own calibration, and default values for metrics without one */
export function effectiveRanges(calibrated: CalibrationRanges | null | undefined): CalibrationRanges {
  return { ...DEFAULT_CALIBRATION_RANGES, ...(calibrated ?? {}) }
}
