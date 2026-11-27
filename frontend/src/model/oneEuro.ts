/**
 * 1€ filter (Casiez, Roussel, Vogel, 2012) — section "Coordinate filtering".
 */
import type { OneEuroParams } from './config'

/**
 * Smoothing factor α = 1 / (1 + 1/(2π·f_c·Δt)) (1€ filter formula).
 * @param fc cutoff frequency, Hz
 * @param dt interval between frames, s
 */
export function smoothingFactor(fc: number, dt: number): number {
  return 1 / (1 + 1 / (2 * Math.PI * fc * dt))
}

/**
 * 1€ filter for a single coordinate.
 *
 * x̂_n = α_n·x_n + (1 − α_n)·x̂_{n−1}, f_c,n = f_c,min + β·|dx̂_n| (1€ filter and cutoff frequency formulas).
 * The derivative is smoothed by a filter with the fixed cutoff frequency `dCutoff`.
 * Δt is taken from the frame timestamps, not from the nominal rate.
 */
export class OneEuroFilter {
  private xPrev: number | null = null
  private dxPrev = 0
  private tPrev = 0

  constructor(private readonly params: OneEuroParams) {}

  /**
   * Filtered value.
   * @param x input value x_n
   * @param t frame timestamp, s
   */
  filter(x: number, t: number): number {
    if (this.xPrev === null) {
      this.xPrev = x
      this.dxPrev = 0
      this.tPrev = t
      return x
    }
    const dt = t - this.tPrev
    // a frame with the same or a smaller timestamp carries no new time information
    if (!(dt > 0)) return this.xPrev

    const { fcMin, beta, dCutoff } = this.params
    const dx = (x - this.xPrev) / dt
    const aD = smoothingFactor(dCutoff, dt)
    const dxHat = aD * dx + (1 - aD) * this.dxPrev
    const fc = fcMin + beta * Math.abs(dxHat)
    const a = smoothingFactor(fc, dt)
    const xHat = a * x + (1 - a) * this.xPrev

    this.xPrev = xHat
    this.dxPrev = dxHat
    this.tPrev = t
    return xHat
  }

  /** Reset the state: the next value passes without smoothing */
  reset(): void {
    this.xPrev = null
    this.dxPrev = 0
    this.tPrev = 0
  }
}
