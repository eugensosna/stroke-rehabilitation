import { onUnmounted, watch } from 'vue'
import type { ExerciseApi } from '@/composables/useExercise'
import type { Handedness } from '@/types/landmarks'

/** A new side is applied only after it has been seen this long, so single misdetections do not flip the picture */
const HAND_SWITCH_MS = 700

/** Reports on which side of the screen the thumb is (left or right hand, palm or back towards the camera) */
export function useThumbSide(exercise: ExerciseApi, apply: (thumbRight: boolean, hand: Handedness | null) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined
  watch(
    () => {
      const fb = exercise.feedback.value
      return fb.thumbSide ? `${fb.thumbSide}:${fb.handedness ?? ''}` : null
    },
    (key) => {
      clearTimeout(timer)
      if (!key) return // no hand or edge-on — keep the current layout
      const [side, hand] = key.split(':')
      timer = setTimeout(
        () => apply(side === 'right', hand === 'Left' || hand === 'Right' ? hand : null),
        HAND_SWITCH_MS,
      )
    },
  )
  onUnmounted(() => clearTimeout(timer))
}
