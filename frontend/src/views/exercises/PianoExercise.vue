<script setup lang="ts">
/**
 * "Piano" — isolated finger movements. The exercise engine checks that only the target finger bends;
 * this component chooses the target key (next note of the selected melody or a random key), plays the note
 * when the key is pressed and advances the melody after a successful repetition.
 */
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import type { ExerciseApi } from '@/composables/useExercise'
import type { useExerciseAudio } from '@/composables/useExerciseAudio'
import { useGameScene } from '@/composables/useGameScene'
import { usePianoMelody } from '@/composables/usePianoMelody'
import MelodyPicker from '@/components/exercise/MelodyPicker.vue'
import { MELODY_BY_ID, NOTE_FREQ, playableNotes, randomNote } from '@/games/melodies'
import { msg } from '@/games/common'
import { PianoScene } from '@/games/piano'
import type { Finger } from '@/model/config'

const props = defineProps<{
  exercise: ExerciseApi
  audio: ReturnType<typeof useExerciseAudio>
  /** Fingers with a sufficient calibration range */
  fingers: Finger[]
  /** The series is running (the picker is hidden behind the intro and result screens otherwise) */
  active: boolean
}>()

const canvas = ref<HTMLCanvasElement | null>(null)
const scene = new PianoScene()
const { on } = useGameScene(canvas, props.exercise, scene)
const { choice } = usePianoMelody()

/** Notes of the selected melody the patient can play (unavailable fingers are skipped) */
const notes = computed<Finger[]>(() =>
  choice.value === 'free' ? [] : playableNotes(MELODY_BY_ID[choice.value], props.fingers),
)
/** Position in the melody; kept between series so the patient can continue the song */
const pos = ref(0)
/** Key for free play */
const freeKey = ref<Finger | null>(null)

const target = computed<Finger | null>(() =>
  notes.value.length > 0 ? notes.value[pos.value % notes.value.length]! : freeKey.value,
)

function syncScene() {
  props.exercise.setTarget(target.value)
  scene.setTarget(target.value)
  const id = choice.value
  if (id === 'free' || notes.value.length === 0) {
    scene.setMelody(null)
    return
  }
  const i = pos.value % notes.value.length
  scene.setMelody({
    title: msg(`games.piano.melodies.${id}`),
    upcoming: notes.value.slice(i),
    done: i,
    total: notes.value.length,
  })
}

function resetMelody() {
  pos.value = 0
  freeKey.value = randomNote(props.fingers, null)
  syncScene()
}

onMounted(resetMelody)
watch(choice, resetMelody)

// the key goes down to the goal — play its note right away
on('goalReached', () => {
  const k = target.value
  if (!k) return
  props.audio.note(NOTE_FREQ[k])
  scene.onPress(k)
})
on('success', () => scene.onSuccess())
on('fail', () => scene.onFail())
on('paused', () => scene.onPaused())
on('repetitionEnd', (e) => {
  if (e.type !== 'repetitionEnd' || !e.record.success) return // a failed note is repeated
  if (notes.value.length > 0) {
    pos.value++
    if (pos.value % notes.value.length === 0) scene.onMelodyComplete()
  } else {
    freeKey.value = randomNote(props.fingers, freeKey.value)
  }
  syncScene()
})

watch(
  () => props.exercise.feedback.value.movedFingers,
  (fingers) => scene.setMovedFingers(fingers),
)

/**
 * Key order follows the hand: keys go from the thumb side of the screen (left or right hand).
 * A new layout is applied only after it has been seen this long, so single misdetections do not flip the keys.
 */
const HAND_SWITCH_MS = 700
let handTimer: ReturnType<typeof setTimeout> | undefined
watch(
  () => {
    const fb = props.exercise.feedback.value
    return fb.thumbSide ? `${fb.thumbSide}:${fb.handedness ?? ''}` : null
  },
  (key) => {
    clearTimeout(handTimer)
    if (!key) return // no hand or edge-on — keep the current layout
    const [side, hand] = key.split(':')
    handTimer = setTimeout(
      () => scene.setLayout(side === 'right', hand === 'Left' || hand === 'Right' ? hand : null),
      HAND_SWITCH_MS,
    )
  },
)
onUnmounted(() => clearTimeout(handTimer))
</script>

<template>
  <div class="flex h-full w-full flex-col">
    <div v-if="active" class="flex justify-center border-b border-amber-200 bg-amber-50 px-3 py-1">
      <MelodyPicker :audio="audio" compact />
    </div>
    <canvas ref="canvas" class="game-canvas min-h-0 flex-1" :aria-label="$t('games.aria.piano')" />
  </div>
</template>

<style scoped>
.game-canvas {
  display: block;
  width: 100%;
}
</style>
