import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { HAND_LOST_MS, useHandCountdown } from '@/composables/useHandCountdown'
import type { HandFrame } from '@/types/landmarks'

const FRAME_MS = 50

function setup(seconds = 5) {
  let listener: (f: HandFrame) => void = () => {}
  const active = ref(true)
  const onComplete = vi.fn()
  const countdown = useHandCountdown(
    { onFrame: (cb) => ((listener = cb), () => (listener = () => {})) },
    { active, seconds: () => seconds, onComplete },
  )
  /** Frames with or without a hand for the given time */
  const feed = (ms: number, hand = true) => {
    for (let t = 0; t < ms; t += FRAME_MS) {
      vi.advanceTimersByTime(FRAME_MS)
      listener({
        landmarks: hand ? [{ x: 0.5, y: 0.5, z: 0 }] : null,
        handedness: hand ? 'Right' : null,
        width: 1280,
        height: 720,
        timestamp: performance.now(),
        source: 'local',
      })
    }
  }
  return { active, onComplete, countdown, feed }
}

describe('useHandCountdown', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it.each([5, 10])('counts %i s down and completes once', (seconds) => {
    const { active, onComplete, countdown, feed } = setup(seconds)
    onComplete.mockImplementation(() => (active.value = false))
    expect(countdown.remaining.value).toBeNull()
    feed(FRAME_MS)
    const seen = [countdown.remaining.value]
    for (let i = 1; i < seconds; i++) {
      feed(1000)
      seen.push(countdown.remaining.value)
    }
    expect(seen).toEqual(Array.from({ length: seconds }, (_, i) => seconds - i))
    expect(onComplete).not.toHaveBeenCalled()
    feed(1000)
    expect(onComplete).toHaveBeenCalledTimes(1)
    feed(20_000)
    expect(onComplete).toHaveBeenCalledTimes(1)
  })

  it('does not count without a hand', () => {
    const { onComplete, countdown, feed } = setup()
    feed(20_000, false)
    expect(countdown.remaining.value).toBeNull()
    expect(onComplete).not.toHaveBeenCalled()
  })

  it('starts over when the hand is lost', () => {
    const { onComplete, countdown, feed } = setup()
    feed(4000)
    feed(HAND_LOST_MS + FRAME_MS, false)
    expect(countdown.remaining.value).toBeNull()
    feed(4000)
    expect(onComplete).not.toHaveBeenCalled()
    feed(1100)
    expect(onComplete).toHaveBeenCalledTimes(1)
  })

  it('a short detection dropout only pauses the countdown', () => {
    const { countdown, feed } = setup()
    feed(2500)
    expect(countdown.remaining.value).toBe(3)
    feed(HAND_LOST_MS - 2 * FRAME_MS, false)
    expect(countdown.remaining.value).toBe(3)
    feed(300)
    expect(countdown.remaining.value).toBe(3)
  })

  it('starts over when frames stop arriving', () => {
    const { countdown, feed } = setup()
    feed(3000)
    vi.advanceTimersByTime(HAND_LOST_MS)
    expect(countdown.remaining.value).toBeNull()
    feed(FRAME_MS)
    expect(countdown.remaining.value).toBe(5)
  })

  it('starts over when it is switched off and on (cancel, next screen)', () => {
    const { active, onComplete, countdown, feed } = setup()
    feed(4000)
    active.value = false
    feed(10_000)
    expect(countdown.remaining.value).toBeNull()
    expect(onComplete).not.toHaveBeenCalled()
    active.value = true
    feed(FRAME_MS)
    expect(countdown.remaining.value).toBe(5)
  })
})
