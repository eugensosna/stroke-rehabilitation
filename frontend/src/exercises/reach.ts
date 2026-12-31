/**
 * Vertical reach of the hand and the help rules of the "Tennis" game (no Vue).
 * Heights are fractions of the working range: 0 — bottom, 1 — top. The rules see only the hand, so a hand raised
 * by leaning the trunk counts the same as one raised by the arm.
 */

/** Interval occupied by the hand: from the lowest to the highest fingertip, always including the palm centre */
export interface Reach {
  top: number
  bottom: number
}

export interface ReachParams {
  /** Time during which a hand movement counts, s */
  tReach: number
  /** Height tolerance */
  reachTol: number
  /** Share of the distance to the ball that is enough */
  reachShare: number
  /** Smallest movement that counts */
  reachMin: number
}

/** Interval of the hand from the heights of the palm centre and the fingertips (all growing upwards) */
export function handReach(center: number, tips: readonly number[]): Reach {
  return { top: Math.max(center, ...tips), bottom: Math.min(center, ...tips) }
}

/** The point of the interval closest to the given height */
export const nearestReach = (r: Reach, y: number): number => Math.min(r.top, Math.max(r.bottom, y))

export class ReachHistory {
  private samples: (Reach & { t: number })[] = []

  constructor(private readonly params: ReachParams) {}

  push(t: number, reach: Reach): void {
    this.samples.push({ t, top: reach.top, bottom: reach.bottom })
    const from = t - this.params.tReach
    while (this.samples[0].t < from) this.samples.shift()
  }

  clear(): void {
    this.samples = []
  }

  /**
   * The ball that crosses the paddle line at height y at the moment tHit deserves help: during tReach seconds before
   * the hit the hand was at that height or moved noticeably towards it. A motionless hand gets no help.
   */
  helps(y: number, tHit: number): boolean {
    const { tReach, reachTol, reachShare, reachMin } = this.params
    /** Largest distance to the ball so far */
    let far = 0
    let prevSide = 0
    for (const s of this.samples) {
      if (s.t < tHit - tReach || s.t > tHit) continue
      // distance from the interval to the ball, positive — the ball is above the hand
      const gap = y > s.top ? y - s.top : y < s.bottom ? y - s.bottom : 0
      const side = Math.sign(gap)
      // reached, or a jerk carried the hand past the ball between two camera frames
      if (Math.abs(gap) <= reachTol || side === -prevSide) return true
      prevSide = side
      far = Math.max(far, Math.abs(gap))
      const moved = far - Math.abs(gap)
      if (moved >= reachMin && moved >= reachShare * far) return true
    }
    return false
  }
}
