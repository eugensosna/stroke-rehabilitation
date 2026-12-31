/**
 * The hand the patient plays with: chosen with a button or recognised in front of the camera before the series.
 * During a series the hand is locked; the patient's own choice always takes precedence over the recognised one.
 */
import { computed, readonly, ref } from 'vue'
import type { PlayingHand } from '@/types/exercise'
import type { HandFrame, Handedness } from '@/types/landmarks'

export type HandChoice = 'auto' | PlayingHand
export const HAND_CHOICES: readonly HandChoice[] = ['auto', 'right', 'left']

const STORAGE_KEY = 'exercise.playingHand'

export interface PlayingHandOptions {
  /** Frames in a row with the same label before the hand is recognised */
  detectFrames: number
  /** Frames in a row before a decision already made is changed */
  switchFrames: number
}

function load(): HandChoice {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return HAND_CHOICES.find((c) => c === raw) ?? 'auto'
  } catch {
    return 'auto'
  }
}

const sideOf = (h: Handedness): PlayingHand => (h === 'Right' ? 'right' : 'left')

export function usePlayingHand(options: PlayingHandOptions) {
  const choice = ref<HandChoice>(load())
  const detected = ref<PlayingHand | null>(null)
  const locked = ref<PlayingHand | null>(null)
  /** Both hands are visible, so the hand cannot be recognised */
  const bothVisible = ref(false)
  /** Only the other hand is in the frame */
  const otherOnly = ref(false)

  /** null — not known yet */
  const hand = computed(() => locked.value ?? (choice.value === 'auto' ? detected.value : choice.value))
  const handedness = computed<Handedness | null>(() =>
    hand.value === null ? null : hand.value === 'right' ? 'Right' : 'Left',
  )

  let label: Handedness | null = null
  let sameFrames = 0
  let bothFrames = 0

  function resetDetection() {
    detected.value = null
    bothVisible.value = false
    label = null
    sameFrames = 0
    bothFrames = 0
  }

  function handleFrame(frame: HandFrame) {
    const visible = frame.visibleHands ?? (frame.handedness ? [frame.handedness] : [])
    otherOnly.value = hand.value !== null && frame.landmarks === null && visible.length > 0
    if (locked.value !== null || choice.value !== 'auto') return

    if (visible.length > 1) {
      label = null
      sameFrames = 0
      if (++bothFrames >= options.switchFrames) {
        bothVisible.value = true
        detected.value = null
      }
      return
    }
    bothFrames = 0
    bothVisible.value = false
    const next = visible[0] ?? null
    sameFrames = next === null ? 0 : next === label ? sameFrames + 1 : 1
    label = next
    if (label !== null && sameFrames >= options.detectFrames) detected.value = sideOf(label)
  }

  function setChoice(next: HandChoice) {
    if (locked.value !== null || next === choice.value) return
    choice.value = next
    resetDetection()
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // private mode / blocked storage — the choice is simply not saved
    }
  }

  /** Start of a series: the hand no longer changes */
  function lock() {
    locked.value = hand.value
  }

  /** End of a series: before the next one the hand is recognised again */
  function unlock() {
    locked.value = null
    resetDetection()
  }

  return {
    choice: readonly(choice),
    hand,
    handedness,
    bothVisible: readonly(bothVisible),
    otherOnly: readonly(otherOnly),
    handleFrame,
    setChoice,
    lock,
    unlock,
  }
}

export type PlayingHandApi = ReturnType<typeof usePlayingHand>
