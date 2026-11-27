<script setup lang="ts">
/**
 * "Arkanoid with bonuses" (arkade2 game) as an exercise with unified control: frames come from the shared source
 * of the exercise shell, the paddle follows the palm centre (u of the exercise engine), the hand is shown on the field.
 * A hit ball is a successful repetition, a lost life is a failed one. After a loss or a win the game
 * starts again while the series lasts.
 */
import { onUnmounted, ref, watch } from 'vue'
import type { ExerciseApi } from '@/composables/useExercise'
import { H, PADDLE_Y, W } from '@/composables/arkanoid/config'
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
    afterPaddle: (c) => {
      const x = paddleCenter()
      if (x !== null) drawHandOverlay(c, props.exercise.feedback.value.hand, x, PADDLE_Y - 120, 75)
    },
  },
  onPaddleHit: () => props.exercise.reportOutcome(true),
  onLifeLost: () => props.exercise.reportOutcome(false),
  autoLaunchMs: 1200,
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

// series: start / finish / pause when the hand is lost
watch(
  () => [props.exercise.running.value, props.exercise.state.value] as const,
  ([running, state]) => {
    const s = game.screen.value
    if (running && (s === 'menu' || s === 'gameover' || s === 'win')) game.startGame()
    else if (running && state !== 'Paused' && s === 'paused') game.togglePause()
    else if ((!running || state === 'Paused') && s === 'playing') game.togglePause()
  },
  { immediate: true },
)

// loss or win in the middle of a series — a new game after a short pause
let restartTimer: ReturnType<typeof setTimeout> | null = null
watch(game.screen, (s) => {
  if ((s === 'gameover' || s === 'win') && props.exercise.running.value) {
    restartTimer = setTimeout(() => {
      if (props.exercise.running.value) game.startGame()
    }, 1500)
  }
})
onUnmounted(() => {
  if (restartTimer) clearTimeout(restartTimer)
})

const { score, lives, wave } = game
</script>

<template>
  <div class="arkade2">
    <canvas ref="canvas" class="arkade2-canvas" :width="W" :height="H" :aria-label="$t('games.aria.arkade2')" />
    <div class="arkade2-hud" aria-live="polite">
      <span>{{ $t('arkanoid.score') }}: <b>{{ score }}</b></span>
      <span>{{ $t('arkanoid.lives') }}: <b>{{ lives }}</b></span>
      <span>{{ $t('arkanoid.wave') }}: <b>{{ wave + 1 }}</b></span>
    </div>
    <p v-if="game.screen.value === 'gameover'" class="arkade2-msg">{{ $t('arkanoid.livesOver') }}</p>
    <p v-else-if="game.screen.value === 'win'" class="arkade2-msg">{{ $t('arkanoid.winRestart') }}</p>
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
  height: 100%;
  max-width: 100%;
  aspect-ratio: 4 / 3;
  background: #0b1026;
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

.arkade2-msg {
  position: absolute;
  bottom: 40%;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.92);
  padding: 8px 18px;
  font-size: 24px;
  font-weight: 600;
  color: #0f172a;
}
</style>
