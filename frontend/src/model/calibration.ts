/**
 * Calibrating the metrics to the patient's hand (section "Calibrating the metrics to the patient's hand").
 */
import { percentile } from './percentile'

/** Direction of change of a metric during the movement */
export type MetricDirection = 'increasing' | 'decreasing'

/** Individual range of a control metric */
export interface CalibrationRange {
  /** x_r — value in the starting position */
  xr: number
  /** x_g — value at the position of maximum movement */
  xg: number
  /** |x_g − x_r| < Δx_min — the exercise for this metric is unavailable */
  unavailable: boolean
}

/**
 * Range from the recorded metric values: x_r and x_g are the 5th and 95th percentiles
 * (reversed for decreasing metrics).
 * @param values metric values during the recording
 * @param direction direction of change of the metric during the movement
 * @param dxMin Δx_min — minimum allowed range
 * @param pLow, pHigh percentile fractions (default 0.05 and 0.95)
 * @returns null if there are no records
 */
export function calibrateRange(
  values: readonly number[],
  direction: MetricDirection,
  dxMin: number,
  pLow = 0.05,
  pHigh = 0.95,
): CalibrationRange | null {
  const lo = percentile(values, pLow)
  const hi = percentile(values, pHigh)
  if (lo === null || hi === null) return null
  const [xr, xg] = direction === 'increasing' ? [lo, hi] : [hi, lo]
  return { xr, xg, unavailable: Math.abs(xg - xr) < dxMin }
}

/** Clamp a value to [0; 1] */
export const clamp01 = (v: number): number => Math.min(1, Math.max(0, v))

/**
 * Normalised degree of movement completion u = min(1, max(0, (x − x_r)/(x_g − x_r)))
 * (normalised metric formula). The movement direction is accounted for by the sign of x_g − x_r.
 */
export function normalize(x: number, range: Pick<CalibrationRange, 'xr' | 'xg'>): number {
  const span = range.xg - range.xr
  if (span === 0) return 0
  return clamp01((x - range.xr) / span)
}

/**
 * Range update taking into account the largest amplitude of the previous session
 * (short calibration): x_g moves away from x_r by at least A_max.
 * @param range range of the short calibration
 * @param maxAmplitude A_max of the previous session (in metric units)
 * @param dxMin Δx_min for recomputing the unavailability flag
 */
export function extendRange(
  range: CalibrationRange,
  maxAmplitude: number | null | undefined,
  dxMin: number,
): CalibrationRange {
  if (maxAmplitude === null || maxAmplitude === undefined || !(maxAmplitude > 0)) return range
  const sign = range.xg >= range.xr ? 1 : -1
  const span = Math.max(Math.abs(range.xg - range.xr), maxAmplitude)
  const xg = range.xr + sign * span
  return { xr: range.xr, xg, unavailable: Math.abs(xg - range.xr) < dxMin }
}
