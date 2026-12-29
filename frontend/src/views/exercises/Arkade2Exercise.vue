<script setup lang="ts">
/**
 * "Arkanoid with bonuses" (arkade2 game) as an exercise with unified control: frames come from the shared source
 * of the exercise shell, the paddle follows the palm centre (u of the exercise engine), the hand is shown on the field.
 * A hit ball is a successful repetition, a lost one is a failed one. The series lasts until all bricks are broken.
 */
import { ref, watch } from 'vue'
import type { ExerciseApi } from '@/composables/useExercise'
import { H, W } from '@/composables/arkanoid/config'
import { useArkanoidEngine } from '@/composables/arkanoid/useArkanoidEngine'
import { drawHandOverlay } from '@/games/handOverlay'
import type { Difficulty } from '@/types/arkanoid'

const props = defineProps<{ exercise: ExerciseApi; sound: boolean }>()
const canvas = ref<HTMLCanvasElement | null>(null)

/** Paddle centre from the palm position (null — no hand, the paddle stays) */
function paddleCenter(): number | null {
  if (!props.exercise.feedback.value.handPos) return null
  const pw = game.diffConfig.value.paddleWidth
  return pw / 2 + Math.min(1, Math.max(0, props.exercise.u.value)) * (W - pw)
}

const game = useArkanoidEngine(canvas, {
  keyDirection: () => 0,
  paddleTarget: paddleCenter,
  layers: {
    afterPaddle: (c, paddleY) => {
      const x = paddleCenter()
      if (x !== null) drawHandOverlay(c, props.exercise.feedback.value.hand, x, paddleY - 120, 75)
    },
  },
  onPaddleHit: () => props.exercise.reportOutcome(true),
  onLifeLost: () => props.exercise.reportOutcome(false),
  onField: (cleared, total) => props.exercise.setField(cleared, total),
  autoLaunchMs: 1200,
  fitHeight: true,
})
game.musicOn.value = false
watch(
  () => props.sound,
  (on) => (game.sfxOn.value = on),
  { immediate: true },
)

/** Game difficulty from the exercise level */
const difficultyFor = (L: number): Difficulty => (L <= 3 ? 'easy' : L <= 7 ? 'normal' : 'hard')
watch(
  () => props.exercise.level.value,
  (L) => (game.difficulty.value = difficultyFor(L)),
  { immediate: true },
)

// series: a new field at the start, pause when the hand is lost or the series is over
watch(
  () => [props.exercise.running.value, props.exercise.state.value] as const,
  ([running, state], old) => {
    const s = game.screen.value
    if (running && !old?.[0]) game.startGame()
    else if (running && state !== 'Paused' && s === 'paused') game.togglePause()
    else if ((!running || state === 'Paused') && s === 'playing') game.togglePause()
  },
  { immediate: true },
)

const { score } = game
</script>

<template>
  <div class="arkade2">
    <canvas ref="canvas" class="arkade2-canvas" :width="W" :height="H" :aria-label="$t('games.aria.arkade2')" />
    <div class="arkade2-hud" aria-live="polite">
      <span>{{ $t('arkanoid.score') }}: <b>{{ score }}</b></span>
    </div>
  </div>
</template>

<style scoped>
.arkade2 {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  background: radial-gradient(circle at 50% 0%, #13173a 0%, #05060f 70%);
}

.arkade2-canvas {
  width: 100%;
  height: 100%;
  /* the field keeps its proportions inside the element */
  object-fit: contain;
}

.arkade2-hud {
  position: absolute;
  top: 8px;
  left: 12px;
  display: flex;
  gap: 18px;
  font-size: 18px;
  color: #e2e8f0;
}
</style>
