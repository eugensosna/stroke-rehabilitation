<script setup lang="ts">
// "Fruit and Sabre" — wide hand movements; the sabre follows the palm centre and cuts the fruits, not the bomb.
import { ref, watch } from 'vue'
import type { ExerciseApi } from '@/composables/useExercise'
import type { useExerciseAudio } from '@/composables/useExerciseAudio'
import { useGameScene } from '@/composables/useGameScene'
import { FRUIT_IMAGES, loadSprites } from '@/games/fruitArt'
import { FruitsScene } from '@/games/fruits'

const props = defineProps<{ exercise: ExerciseApi; audio: ReturnType<typeof useExerciseAudio> }>()
const canvas = ref<HTMLCanvasElement | null>(null)
const { tone } = props.audio
// one fruit is one repetition; a bomb is not
const scene = new FruitsScene({
  onCut: (assisted, combo) => {
    tone(700, 0.08)
    if (combo) tone(900, 0.08, 0.08)
    for (const a of assisted) props.exercise.reportOutcome(true, { assisted: a })
  },
  onMiss: () => {
    tone(220, 0.12, 0, 0.07)
    props.exercise.reportOutcome(false, { assisted: false })
  },
  onBombLaunch: () => {
    tone(160, 0.15)
    tone(160, 0.15, 0.22)
  },
  onBomb: () => {
    tone(130, 0.4, 0, 0.12)
    props.exercise.finish('bomb')
  },
  onHelp: (on) => {
    props.exercise.setHelper(on)
    if (!on) return
    tone(440, 0.12, 0, 0.07)
    tone(550, 0.18, 0.12, 0.07)
  },
})
useGameScene(canvas, props.exercise, scene)
void loadSprites(FRUIT_IMAGES).then((sprites) => scene.setSprites(sprites))

// every camera frame, with its own time: the cut is checked between frames, not between renders
watch(
  () => props.exercise.feedback.value,
  (f) => scene.setHand(f.handPos, props.exercise.uTime.value / 1000),
)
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
  <canvas ref="canvas" class="game-canvas" :aria-label="$t('games.aria.fruits')" />
</template>

<style scoped>
.game-canvas {
  display: block;
  width: 100%;
  height: 100%;
}
</style>
