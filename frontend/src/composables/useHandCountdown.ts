/**
 * Hands-free countdown: runs only while a hand is visible and calls onComplete at zero.
 *
 * Time is counted between consecutive frames with a hand, so a frame without one pauses the countdown.
 * Without a hand (or without any frames, e.g. the camera was unplugged) for HAND_LOST_MS it starts over;
 * the short tolerance keeps a single missed detection from resetting the countdown.
 */
import { computed, getCurrentInstance, onUnmounted, readonly, ref, watch, type Ref } from 'vue'
import type { HandFrame } from '@/types/landmarks'

export const START_COUNTDOWN_S = 5
export const REPLAY_COUNTDOWN_S = 10
export const HAND_LOST_MS = 500

export interface HandCountdownOptions {
  /** The countdown is allowed; switching it on or off starts over */
  active: Readonly<Ref<boolean>>
  /** Length of the countdown, s */
  seconds: () => number
  onComplete: () => void
}

export function useHandCountdown(
  source: { onFrame(cb: (frame: HandFrame) => void): () => void },
  options: HandCountdownOptions,
) {
  const handVisible = ref(false)
  const elapsedMs = ref(0)
  let lastHandT: number | null = null
  let lostTimer: ReturnType<typeof setTimeout> | null = null

  /** Whole seconds left; null — waiting for a hand */
  const remaining = computed(() =>
    options.active.value && handVisible.value ? Math.max(1, Math.ceil(options.seconds() - elapsedMs.value / 1000)) : null,
  )

  function reset() {
    if (lostTimer) clearTimeout(lostTimer)
    lostTimer = null
    lastHandT = null
    elapsedMs.value = 0
    handVisible.value = false
  }

  function handleFrame(frame: HandFrame) {
    if (!options.active.value) return
    if (!frame.landmarks) {
      lastHandT = null
      return
    }
    if (lostTimer) clearTimeout(lostTimer)
    lostTimer = setTimeout(reset, HAND_LOST_MS)
    handVisible.value = true
    if (lastHandT !== null) {
      const dt = frame.timestamp - lastHandT
      // a stalled page delays the timer as well, so the gap is checked here too
      elapsedMs.value = dt < HAND_LOST_MS ? elapsedMs.value + dt : 0
    }
    lastHandT = frame.timestamp
    if (elapsedMs.value >= options.seconds() * 1000) {
      reset()
      options.onComplete()
    }
  }

  const off = source.onFrame(handleFrame)
  const stopWatch = watch(options.active, reset, { flush: 'sync' })

  function dispose() {
    off()
    stopWatch()
    reset()
  }
  if (getCurrentInstance()) onUnmounted(dispose)

  return { remaining, handVisible: readonly(handVisible), reset, dispose }
}
