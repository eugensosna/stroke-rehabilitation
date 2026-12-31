<script setup lang="ts">
// "Tennis" — raising and lowering the hand; the paddle follows the hand, the computer plays on the other side.
import { ref, watch } from 'vue'
import type { ExerciseApi } from '@/composables/useExercise'
import type { useExerciseAudio } from '@/composables/useExerciseAudio'
import { useGameScene } from '@/composables/useGameScene'
import { TennisScene } from '@/games/tennis'
import type { PlayingHand } from '@/types/exercise'

const props = defineProps<{
  exercise: ExerciseApi
  audio: ReturnType<typeof useExerciseAudio>
  /** null — not known yet, the field stays as it is */
  hand: PlayingHand | null
}>()
const canvas = ref<HTMLCanvasElement | null>(null)
const { tone } = props.audio
// one approach of the ball to the patient is one repetition; a miss of the computer is not
const scene = new TennisScene({
  onHit: (assisted) => {
    tone(660, 0.1)
    props.exercise.reportOutcome(true, { assisted })
  },
  onMiss: () => {
    tone(220, 0.2, 0, 0.1)
    props.exercise.reportOutcome(false, { assisted: false })
  },
  onComputerHit: () => tone(440, 0.1),
  onWall: () => tone(300, 0.05, 0, 0.05),
  onPoint: () => {
    tone(523, 0.12)
    tone(784, 0.2, 0.12)
  },
})
useGameScene(canvas, props.exercise, scene)

watch(
  () => props.exercise.feedback.value,
  (f) => scene.setHand(f.reach ?? null, props.exercise.u.value),
)
watch(
  () => props.exercise.level.value,
  (L) => scene.setLevel(L),
  { immediate: true },
)
// before setActive: the side is fixed as soon as the series starts
watch(
  () => props.hand,
  (hand) => hand && scene.setSide(hand),
  { immediate: true },
)
watch(
  () => props.exercise.running.value,
  (r) => scene.setActive(r),
  { immediate: true },
)
</script>

<template>
  <canvas ref="canvas" class="game-canvas" :aria-label="$t('games.aria.tennis')" />
</template>

<style scoped>
.game-canvas {
  display: block;
  width: 100%;
  height: 100%;
}
</style>
