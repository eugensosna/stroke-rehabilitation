/**
 * Filtering of all hand landmarks (section "Coordinate filtering").
 */
import type { OneEuroParams } from './config'
import { LANDMARK_COUNT, type Vec3 } from './coords'
import { OneEuroFilter } from './oneEuro'

/**
 * 63 1€ filters (21 points × 3 coordinates).
 *
 * A frame without a hand does not update the filter state. If there is no hand for longer than t_lost,
 * the filters are reset so as not to smooth the jump between the old and the new position.
 */
export class HandFilter {
  private readonly filters: OneEuroFilter[]
  private lastSeen: number | null = null

  /**
   * @param params 1€ filter parameters
   * @param tLost t_lost, s
   */
  constructor(
    params: OneEuroParams,
    private readonly tLost: number,
  ) {
    this.filters = Array.from({ length: LANDMARK_COUNT * 3 }, () => new OneEuroFilter(params))
  }

  /**
   * Processes a frame.
   * @param points isotropic coordinates of 21 points or null if no hand was detected
   * @param t frame timestamp, s
   * @returns filtered points or null for a frame without a hand
   */
  update(points: readonly Vec3[] | null, t: number): Vec3[] | null {
    if (this.lastSeen !== null && t - this.lastSeen > this.tLost) this.reset()
    if (!points) return null
    this.lastSeen = t
    return points.map((p, i) => ({
      x: this.filters[3 * i].filter(p.x, t),
      y: this.filters[3 * i + 1].filter(p.y, t),
      z: this.filters[3 * i + 2].filter(p.z, t),
    }))
  }

  /** Reset all filters */
  reset(): void {
    this.filters.forEach((f) => f.reset())
    this.lastSeen = null
  }
}
