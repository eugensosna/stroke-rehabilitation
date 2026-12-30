<script setup lang="ts">
// "Balloons" — an exact touch with both hands; the needle of each hand is the tip of its index finger.
import { ref, watch } from 'vue'
import type { ExerciseApi } from '@/composables/useExercise'
import type { useExerciseAudio } from '@/composables/useExerciseAudio'
import { useGameScene } from '@/composables/useGameScene'
import { BalloonPopScene } from '@/games/balloonPop'

const props = defineProps<{ exercise: ExerciseApi; audio: ReturnType<typeof useExerciseAudio> }>()
const canvas = ref<HTMLCanvasElement | null>(null)
const { tone } = props.audio
// one balloon is one repetition; points are given only for the hand of the same side
const scene = new BalloonPopScene({
  onResult: (result) => {
    if (result.hand) tone(result.assisted ? 600 : 800, 0.08)
    else if (result.failReason === 'cactus') tone(250, 0.12)
    props.exercise.reportOutcome(result.hand !== null, { ...result, points: !result.assisted })
  },
  onSpeedUp: () => {
    tone(520, 0.12, 0.12, 0.06)
    tone(660, 0.16, 0.24, 0.06)
  },
})
useGameScene(canvas, props.exercise, scene)

// every camera frame, with its own time: a touch is checked between frames, not between renders
watch(
  () => props.exercise.feedback.value,
  (f) => scene.setHands(f.hands, props.exercise.uTime.value / 1000),
)
watch(
  () => props.exercise.score.value,
  (score) => scene.setScore(score),
  { immediate: true },
)
// before setActive: the level sets the speed at the start of the series
watch(
  () => props.exercise.level.value,
  (L) => scene.setLevel(L),
  { immediate: true },
)
watch(
  () => props.exercise.running.value,
  (r) => scene.setActive(r, props.exercise.total.value),
  { immediate: true },
)
</script>

<template>
  <canvas ref="canvas" class="game-canvas" :aria-label="$t('games.aria.balloonPop')" />
</template>

<style scoped>
.game-canvas {
  display: block;
  width: 100%;
  height: 100%;
}
</style>
