<script setup lang="ts">
// "Fill the glass" — rotation of the hand: the jug follows the hand, one glass is one repetition.
import { computed, ref, watch } from 'vue'
import type { ExerciseApi } from '@/composables/useExercise'
import type { useExerciseAudio } from '@/composables/useExerciseAudio'
import { useGameScene } from '@/composables/useGameScene'
import { rollSign } from '@/exercises/calibration'
import { WaterScene } from '@/games/water'
import type { PlayingHand, RollDirection } from '@/types/exercise'

const props = defineProps<{
  exercise: ExerciseApi
  audio: ReturnType<typeof useExerciseAudio>
  /** null — not known yet, the scene stays as it is */
  hand: PlayingHand | null
  direction: RollDirection
}>()
const canvas = ref<HTMLCanvasElement | null>(null)
const { tone } = props.audio
const scene = new WaterScene({
  onReady: () => props.exercise.beginRepetition(),
  onPour: (hz) => tone(hz, 0.12, 0, 0.05),
  // the sound of a success belongs to the shell
  onResult: ({ success, ...rest }) => {
    if (!success) tone(220, 0.2, 0, 0.08)
    props.exercise.reportOutcome(success, rest)
  },
})
useGameScene(canvas, props.exercise, scene)

watch(
  () => props.exercise.feedback.value,
  (f) => scene.setHand(!!f.roll),
)
watch(
  () => props.exercise.level.value,
  (L) => scene.setLevel(L),
  { immediate: true },
)
// clockwise in the camera frame is to the left on the mirrored screen
const side = computed(() => (props.hand && rollSign(props.hand, props.direction) === 1 ? -1 : 1))
watch(
  () => [props.hand, side.value] as const,
  ([hand, s]) => hand && scene.setSide(s),
  { immediate: true },
)
watch(
  () => props.exercise.running.value,
  (r) => scene.setActive(r, props.exercise.total.value),
  { immediate: true },
)
</script>

<template>
  <canvas ref="canvas" class="game-canvas" :aria-label="$t('games.aria.water')" />
</template>

<style scoped>
.game-canvas {
  display: block;
  width: 100%;
  height: 100%;
}
</style>
