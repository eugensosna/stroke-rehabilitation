/**
 * Series aggregation (section "Session metrics for the specialist", table 2.2 of the thesis).
 * The report contains only numerical metrics — no landmark coordinates or images.
 */
import { FINGERS, type Finger, type MetricKind } from '@/model/config'
import { isolationIndex } from '@/model/isolation'
import { toDegrees } from '@/model/metrics'
import { amplitude, intervalVariation, mean, repetitionFrequency, repetitionIntervals } from '@/model/temporal'
import type { CalibrationRanges, EndReason, PlayingHand, RangeKey, RepetitionReport, SeriesReport, SideReport } from '@/types/exercise'
import { metricInfo, type ExerciseDefinition } from './definitions'
import type { EngineRepetition, FrameStatsSummary } from './engine'

export interface SeriesReportInput {
  definition: ExerciseDefinition
  repetitions: readonly EngineRepetition[]
  calibration: CalibrationRanges
  startLevel: number
  endLevel: number
  /** Series start (date for the report) */
  startedAt: Date
  /** Timestamp of the first frame of the series, s — repetition times are counted from it */
  seriesStartT: number
  frameStats: FrameStatsSummary
  /** ε for ΔΦ_k in the isolation formula */
  isolationEps?: number
  /** The hand the series was played with */
  playingHand?: PlayingHand | null
  endReason?: EndReason
}

export const isAngle = (kind: MetricKind): boolean => kind === 'flexion' || kind === 'roll'

/** Metric value in report units: angles — degrees, distances — fractions of s */
export function toReportUnits(metric: RangeKey, value: number): number {
  return isAngle(metricInfo(metric).kind) ? toDegrees(value) : value
}

const round = (v: number | null, digits = 4): number | null =>
  v === null || !Number.isFinite(v) ? null : Math.round(v * 10 ** digits) / 10 ** digits

/** I_k of a repetition from the ranges ΔΦ_j */
export function repetitionIsolation(rep: EngineRepetition, eps = 1e-6): number | null {
  if (!rep.Phi || !rep.target) return null
  const delta = {} as Record<Finger, number>
  for (const j of FINGERS) delta[j] = amplitude(rep.Phi[j]) ?? 0
  return isolationIndex(rep.target, delta, eps)
}

/**
 * Intervals T_m between the goal-reaching moments of adjacent repetitions.
 * Intervals with a pause, as well as with a failed attempt between them, are excluded.
 */
export function seriesIntervals(reps: readonly EngineRepetition[]): number[] {
  const moments: { t: number; pausedBefore: boolean }[] = []
  reps.forEach((r, i) => {
    if (r.tm === null) return
    const prev = reps[i - 1]
    moments.push({ t: r.tm, pausedBefore: r.pausedBefore || !prev || prev.tm === null })
  })
  // the first moment has no predecessor — its flag is not used
  return repetitionIntervals(moments)
}

/** Results of one side in a game played with both hands; the means describe its own hand only */
export function sideReport(reps: readonly EngineRepetition[], side: PlayingHand): SideReport {
  const all = reps.filter((r) => r.side === side)
  const own = all.filter((r) => r.success && r.hand === side)
  const numbers = (values: (number | null | undefined)[]) => values.filter((v): v is number => typeof v === 'number')
  return {
    attempts: all.length,
    own: own.length,
    assisted: all.filter((r) => r.success && r.hand !== side).length,
    meanReachTimeS: round(mean(numbers(own.map((r) => r.reachTimeS))), 3),
    meanPathEfficiency: round(mean(numbers(own.map((r) => r.pathEfficiency))), 3),
  }
}

export function buildSeriesReport(input: SeriesReportInput): SeriesReport {
  const { definition: def, repetitions: reps, frameStats: fs } = input
  const isolated = def.id === 'isolatedFinger'

  const N = reps.length
  const Ns = reps.filter((r) => r.success).length
  const amplitudes = reps.map((r) => {
    const a = amplitude(r.x)
    return a === null ? null : toReportUnits(r.metric, a)
  })
  const amps = amplitudes.filter((a): a is number => a !== null)
  const T = seriesIntervals(reps)
  const holds = reps.filter((r) => r.success).map((r) => r.holdTime)
  const isolations = reps.map((r) => (isolated ? repetitionIsolation(r, input.isolationEps) : null))

  const usedMetrics = [...new Set(reps.map((r) => r.metric))]
  if (usedMetrics.length === 0) usedMetrics.push(def.metric(def.defaultTarget))
  const ranges = usedMetrics.flatMap((metric) => {
    const r = input.calibration[metric]
    return r ? [{ metric, xr: round(toReportUnits(metric, r.xr))!, xg: round(toReportUnits(metric, r.xg))! }] : []
  })

  const repetitions: RepetitionReport[] = reps.map((r, i) => ({
    index: i + 1,
    target: r.target,
    metric: r.metric,
    startS: round(r.ts - input.seriesStartT, 3)!,
    goalS: r.tm === null ? null : round(r.tm - input.seriesStartT, 3),
    endS: round(r.te - input.seriesStartT, 3)!,
    success: r.success,
    ...(r.assisted === undefined ? {} : { assisted: r.assisted }),
    level: r.level,
    amplitude: round(amplitudes[i]),
    ...(r.y ? { amplitudeY: round(amplitude(r.y)) } : {}),
    holdTimeS: round(r.holdTime, 3)!,
    isolation: round(isolations[i]),
    pausedBefore: r.pausedBefore,
    jointAnglesDeg: r.peakJoints ? FINGERS.map((k) => r.peakJoints![k].map((a) => round(toDegrees(a), 1)!)) : null,
    ...(r.side ? { side: r.side, hand: r.hand ?? null } : {}),
    ...(r.failReason ? { failReason: r.failReason } : {}),
    ...(r.reachTimeS === undefined ? {} : { reachTimeS: round(r.reachTimeS, 3)! }),
    ...(r.pathEfficiency === undefined ? {} : { pathEfficiency: round(r.pathEfficiency, 3) }),
    ...(r.fillError === undefined ? {} : { fillError: round(r.fillError, 3)!, pourCount: r.pourCount }),
  }))

  const span = fs.firstTs !== null && fs.lastTs !== null ? fs.lastTs - fs.firstTs : 0
  const fills = reps.flatMap((r) => (r.fillError === undefined ? [] : [Math.abs(r.fillError)]))
  const isoValues = isolations.filter((v): v is number => v !== null)

  return {
    exerciseId: def.id,
    startedAt: input.startedAt.toISOString(),
    attempts: N,
    successes: Ns,
    ...(reps.some((r) => r.assisted !== undefined) ? { assistedCount: reps.filter((r) => r.assisted).length } : {}),
    ...(input.playingHand ? { playingHand: input.playingHand } : {}),
    ...(def.hands === 'both' ? { sides: { left: sideReport(reps, 'left'), right: sideReport(reps, 'right') } } : {}),
    ...(def.helper
      ? { endReason: input.endReason, helperShare: fs.activeS > 0 ? round((fs.helperS / fs.activeS) * 100, 1)! : 0 }
      : {}),
    ...(fills.length > 0 ? { meanFillError: round(mean(fills), 3) } : {}),
    successRatePct: N > 0 ? round((Ns / N) * 100, 1) : null,
    meanAmplitude: round(mean(amps)),
    maxAmplitude: amps.length > 0 ? round(Math.max(...amps)) : null,
    amplitudeUnit: isAngle(def.kind) ? 'deg' : def.kind === 'depth' ? 'depth' : def.kind === 'position' ? 'frame' : 's',
    frequencyHz: round(repetitionFrequency(T)),
    rhythmCvPct: round(intervalVariation(T), 2),
    meanHoldTimeS: round(mean(holds), 3),
    meanIsolation: isolated ? round(mean(isoValues)) : null,
    ranges,
    startLevel: input.startLevel,
    endLevel: input.endLevel,
    activeDurationMin: round(fs.activeS / 60, 2)!,
    detectionRatePct: fs.frames > 0 ? round((fs.handFrames / fs.frames) * 100, 1)! : 0,
    trackingMode: fs.mode,
    meanFps: fs.frames > 1 && span > 0 ? round(((fs.frames - 1) * 1000) / span, 1)! : 0,
    repetitions,
  }
}
