/**
 * Temporal metrics (section "Amplitude, frequency and rhythm of repetitions").
 */

/**
 * Repetition amplitude A_m = max x(t) − min x(t) on [t_m^s; t_m^e] (amplitude formula).
 * @returns null for an empty sequence
 */
export function amplitude(values: readonly number[]): number | null {
  if (values.length === 0) return null
  let min = Infinity
  let max = -Infinity
  for (const v of values) {
    if (v < min) min = v
    if (v > max) max = v
  }
  return max - min
}

/** Repetition moment for computing intervals */
export interface RepetitionMoment {
  /** t_m — time the goal was reached, s */
  t: number
  /** There was a pause between the previous and this repetition because the hand was lost */
  pausedBefore?: boolean
}

/**
 * Intervals T_m = t_m − t_{m−1}. Intervals that contain a pause are excluded.
 */
export function repetitionIntervals(moments: readonly RepetitionMoment[]): number[] {
  const out: number[] = []
  for (let m = 1; m < moments.length; m++) {
    if (moments[m].pausedBefore) continue
    out.push(moments[m].t - moments[m - 1].t)
  }
  return out
}

/** Mean value */
export function mean(values: readonly number[]): number | null {
  return values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length
}

/**
 * Repetition frequency f = 1/T̄, T̄ = (1/(M−1))·ΣT_m (frequency formula), Hz.
 * @param intervals intervals T_m, s (without intervals with a pause)
 * @returns null if there are fewer than two intervals (M < 3)
 */
export function repetitionFrequency(intervals: readonly number[]): number | null {
  if (intervals.length < 2) return null
  const T = mean(intervals) as number
  return T > 0 ? 1 / T : null
}

/**
 * Coefficient of variation of the intervals V = σ_T/T̄·100 %,
 * σ_T = sqrt(Σ(T_m − T̄)² / (M − 2)) (coefficient of variation formula).
 * @returns null if there are fewer than two intervals (M < 3)
 */
export function intervalVariation(intervals: readonly number[]): number | null {
  const n = intervals.length // n = M − 1
  if (n < 2) return null
  const T = mean(intervals) as number
  if (!(T > 0)) return null
  const ss = intervals.reduce((acc, x) => acc + (x - T) ** 2, 0)
  const sigma = Math.sqrt(ss / (n - 1)) // n − 1 = M − 2
  return (sigma / T) * 100
}
