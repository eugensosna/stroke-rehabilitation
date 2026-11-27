/**
 * Processing rate F = (K − 1)/(t_K − t_1) and share of frames with a hand over a sliding window.
 * Kept separate from Vue for testing.
 */
export class FrameStats {
  private items: { t: number; hand: boolean }[] = []
  private lowSince: number | null = null
  private lowFired = false

  constructor(
    private readonly windowMs: number,
    private readonly minFps: number,
  ) {}

  /**
   * A new processed frame.
   * @returns true if the lowFps condition has just been met (fps < minFps for longer than the averaging interval)
   */
  push(t: number, hand: boolean): boolean {
    this.items.push({ t, hand })
    while (this.items.length > 0 && t - this.items[0].t > this.windowMs) this.items.shift()
    // the window is not full yet (start of operation) — the rate is not estimated
    if (this.span < this.windowMs * 0.9) return false
    if (this.fps >= this.minFps) {
      this.lowSince = null
      return false
    }
    this.lowSince ??= t
    if (!this.lowFired && t - this.lowSince >= this.windowMs) {
      this.lowFired = true
      return true
    }
    return false
  }

  get span(): number {
    const n = this.items.length
    return n < 2 ? 0 : this.items[n - 1].t - this.items[0].t
  }

  /** F = (K − 1)/(t_K − t_1), frames/s */
  get fps(): number {
    const span = this.span
    return span > 0 ? ((this.items.length - 1) * 1000) / span : 0
  }

  /** Share of frames with a hand */
  get detectionRate(): number {
    const n = this.items.length
    return n === 0 ? 0 : this.items.filter((i) => i.hand).length / n
  }

  reset(): void {
    this.items = []
    this.lowSince = null
    this.lowFired = false
  }
}
