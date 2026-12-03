<script setup lang="ts">
/**
 * "Safe" — thumb opposition. The exercise engine checks that the thumb touches exactly the target finger;
 * this component takes the target finger from the combination and moves on after a successful repetition.
 */
import { onMounted, ref, watch } from 'vue'
import type { ExerciseApi } from '@/composables/useExercise'
import { useGameScene } from '@/composables/useGameScene'
import { useThumbSide } from '@/composables/useThumbSide'
import { randomCombination, SafeScene } from '@/games/safe'
import type { Finger, OpposedFinger } from '@/model/config'

const props = defineProps<{
  exercise: ExerciseApi
  /** Fingers with a sufficient calibration range */
  fingers: Finger[]
}>()

const canvas = ref<HTMLCanvasElement | null>(null)
const scene = new SafeScene()
const { on } = useGameScene(canvas, props.exercise, scene)

function newCombination(prev: OpposedFinger | null) {
  const fingers = props.fingers.filter((k): k is OpposedFinger => k !== 1)
  scene.setCombination(randomCombination(fingers, prev))
}

onMounted(() => {
  newCombination(null)
  props.exercise.setTarget(scene.target)
})

on('goalReached', () => scene.onGoalReached())
on('success', () => scene.onSuccess())
on('fail', () => scene.onFail())
on('paused', () => scene.onPaused())
// the finger changes only when the fingers have opened; after a failed attempt it stays the same
on('repetitionEnd', (e) => {
  if (e.type !== 'repetitionEnd') return
  const touched = scene.target
  if (scene.onRepetitionEnd(e.record.success)) newCombination(touched)
  props.exercise.setTarget(scene.target)
})

watch(
  () => props.exercise.feedback.value.wrongFinger,
  (k) => scene.setWrongFinger(k),
)
useThumbSide(props.exercise, (thumbRight) => scene.setLayout(thumbRight))
</script>

<template>
  <canvas ref="canvas" class="game-canvas" :aria-label="$t('games.aria.safe')" />
</template>

<style scoped>
.game-canvas {
  display: block;
  width: 100%;
  height: 100%;
}
</style>
