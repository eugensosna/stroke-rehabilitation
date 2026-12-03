<script setup lang="ts">
// "Arkanoid" — moving the hand left and right; the paddle follows the palm centre, the hand is visible on the field.
import { ref, watch } from 'vue'
import type { ExerciseApi } from '@/composables/useExercise'
import { useGameScene } from '@/composables/useGameScene'
import { ArkanoidScene } from '@/games/arkanoid'

const props = defineProps<{ exercise: ExerciseApi }>()
const canvas = ref<HTMLCanvasElement | null>(null)
// a hit ball is a successful repetition, a missed one is a failed one
const scene = new ArkanoidScene({
  onHit: () => props.exercise.reportOutcome(true),
  onMiss: () => props.exercise.reportOutcome(false),
  onField: (cleared, total) => props.exercise.setField(cleared, total),
})
useGameScene(canvas, props.exercise, scene)

watch(
  () => props.exercise.feedback.value.hand,
  (points) => scene.setHand(points ?? null),
)
watch(
  () => props.exercise.level.value,
  (L) => scene.setLevel(L),
  { immediate: true },
)
watch(
  () => props.exercise.running.value,
  (r) => scene.setActive(r),
  { immediate: true },
)
</script>

<template>
  <canvas ref="canvas" class="game-canvas" :aria-label="$t('games.aria.arkanoid')" />
</template>

<style scoped>
.game-canvas {
  display: block;
  width: 100%;
  height: 100%;
}
</style>
