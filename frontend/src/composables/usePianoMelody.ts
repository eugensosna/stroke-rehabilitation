import { ref, watch } from 'vue'
import { MELODIES, MELODY_BY_ID, NOTE_FREQ, type MelodyChoice } from '@/games/melodies'
import type { useExerciseAudio } from '@/composables/useExerciseAudio'

const STORAGE_KEY = 'piano.melody'

function readChoice(): MelodyChoice {
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    if (v === 'free' || MELODIES.some((m) => m.id === v)) return v as MelodyChoice
  } catch {
    // storage unavailable
  }
  return 'odeToJoy'
}

/** Selected melody, shared by the picker on the intro screen and the game; remembered in localStorage */
const choice = ref<MelodyChoice>(readChoice())
watch(choice, (v) => {
  try {
    localStorage.setItem(STORAGE_KEY, v)
  } catch {
    // the choice will not persist between sessions
  }
})

/** Delay between notes when listening to a melody, s */
const PREVIEW_STEP_S = 0.42

export function usePianoMelody() {
  /** Plays the selected melody once as a hint of what to press */
  function preview(audio: ReturnType<typeof useExerciseAudio>) {
    if (choice.value === 'free') return
    MELODY_BY_ID[choice.value].notes.forEach((k, i) => {
      audio.tone(NOTE_FREQ[k], PREVIEW_STEP_S * 0.95, i * PREVIEW_STEP_S, 0.2, 'triangle')
    })
  }

  return { choice, preview }
}
