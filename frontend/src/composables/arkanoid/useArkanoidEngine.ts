import { clamp } from '@/games/common'
import { computed, onMounted, onUnmounted, ref, watch, type Ref } from 'vue'
import type { Ball, Bonus, BonusType, Brick, Difficulty, GameScreen, Paddle } from '@/types/arkanoid'
import {
  BRICK_GAP,
  BRICK_H,
  BRICK_POINTS,
  BRICK_TOP,
  BRICK_W,
  COLS,
  DIFFICULTIES,
  H,
  MAX_BALLS,
  PADDLE_H,
  PADDLE_KEY_SPEED,
  PADDLE_BOTTOM,
  ROW_COLORS,
  ROWS,
  W,
  WAVES,
} from './config'
import { drawArkanoid, type SceneLayers } from './drawArkanoid'
import { useArkanoidAudio } from './useArkanoidAudio'

export interface ArkanoidEngineOptions {
  /** -1 — left, 1 — right, 0 — no keys pressed */
  keyDirection: () => number
  /** Desired paddle centre (hand or mouse), null — unchanged */
  paddleTarget: () => number | null
  layers?: SceneLayers
  onGameStart?: () => void
  onGameEnd?: () => void
  /** Ball hit by the paddle (exercise: successful repetition) */
  onPaddleHit?: () => void
  /** All balls lost, minus one life (exercise: failed repetition) */
  onLifeLost?: () => void
  /** Automatically launch the ball from the paddle after this many ms (hand-only control, no keys) */
  autoLaunchMs?: number
  /**
   * Exercise mode: one field that is played until all bricks are broken, without a limit of lives.
   * Called for a new field and for every broken brick.
   */
  onField?: (cleared: number, total: number) => void
  /** The field height follows the proportions of the canvas element (portrait screens); H is the minimum */
  fitHeight?: boolean
}

const MAX_FIELD_H = 1200

/** Exercise mode: after this many hits without a broken brick the ball is sent to one of the remaining bricks */
const AIM_AFTER_HITS = 3

// Game state, physics, game loop (60 FPS via requestAnimationFrame) and drawing
export function useArkanoidEngine(canvasRef: Ref<HTMLCanvasElement | null>, options: ArkanoidEngineOptions) {
  const screen = ref<GameScreen>('menu')
  const difficulty = ref<Difficulty>('normal')
  const score = ref(0)
  const lives = ref(3)
  const bricksLeft = ref(0)
  const wave = ref(0)
  const fps = ref(60)

  const diffConfig = computed(() => DIFFICULTIES[difficulty.value])
  const ballSpeed = computed(() => diffConfig.value.ballSpeed * (1 + wave.value * diffConfig.value.speedupPerLevel))

  const audio = useArkanoidAudio(() => screen.value === 'playing')
  const { sfx } = audio

  // Game objects (non-reactive, change every frame)
  const paddle: Paddle = { x: W / 2 - 55, w: DIFFICULTIES.normal.paddleWidth }
  const balls: Ball[] = []
  const bonuses: Bonus[] = []
  const bricks: Brick[] = []

  let ctx: CanvasRenderingContext2D | null = null
  let observer: ResizeObserver | null = null
  let fieldH = H
  let paddleY = H - PADDLE_BOTTOM
  let rafId = 0
  let lastTime = 0
  let ballStuck = true
  let stuckMs = 0
  let idleHits = 0

  // -------------------------------------------------------------------------
  // Level construction
  // -------------------------------------------------------------------------
  function buildBricks() {
    bricks.length = 0
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        // ~18% of bricks carry a bonus
        const roll = Math.random()
        let bonus: BonusType | null = null
        if (roll < 0.07) bonus = 'bigball'
        else if (roll < 0.18) bonus = 'multiball'
        bricks.push({
          x: BRICK_GAP + col * (BRICK_W + BRICK_GAP),
          y: BRICK_TOP + row * (BRICK_H + BRICK_GAP),
          w: BRICK_W,
          h: BRICK_H,
          row,
          col,
          color: ROW_COLORS[row % ROW_COLORS.length].main,
          points: BRICK_POINTS[row % BRICK_POINTS.length],
          alive: true,
          bonus,
        })
      }
    }
    bricksLeft.value = bricks.length
    idleHits = 0
    options.onField?.(0, bricks.length)
  }

  // -------------------------------------------------------------------------
  // Game life cycle
  // -------------------------------------------------------------------------
  function resetPaddle() {
    paddle.w = diffConfig.value.paddleWidth
    paddle.x = (W - paddle.w) / 2
  }

  function resetBall(ball: Ball, speed: number) {
    ball.x = paddle.x + paddle.w / 2
    ball.y = paddleY - 12
    const ang = -Math.PI / 2 + (Math.random() - 0.5) * 0.6
    ball.vx = Math.cos(ang) * speed
    ball.vy = Math.sin(ang) * speed
    ball.r = 10
  }

  /** One ball resting on the paddle */
  function placeStuckBall() {
    balls.length = 0
    balls.push({ x: paddle.x + paddle.w / 2, y: paddleY - 12, vx: 0, vy: 0, r: 10 })
    ballStuck = true
    stuckMs = 0
  }

  function startGame() {
    options.onGameStart?.()
    score.value = 0
    lives.value = diffConfig.value.lives
    resetPaddle()
    bonuses.length = 0
    buildBricks()
    placeStuckBall()
    screen.value = 'playing'
    audio.ensureAudio()
    if (audio.musicOn.value) audio.startMusic()
  }

  function endGame(result: 'gameover' | 'win') {
    screen.value = result
    audio.stopMusic()
    if (result === 'win') sfx.win()
    else sfx.lose()
    options.onGameEnd?.()
  }

  function launch() {
    if (screen.value === 'playing' && ballStuck && balls.length > 0) {
      resetBall(balls[0], ballSpeed.value)
      ballStuck = false
    } else if (screen.value === 'menu' || screen.value === 'gameover' || screen.value === 'win') {
      startGame()
    }
  }

  /** Space: launch the ball / new game / resume */
  function primaryAction() {
    if (screen.value === 'paused') togglePause()
    else launch()
  }

  function loseLife() {
    options.onLifeLost?.()
    if (options.onField) {
      placeStuckBall()
      return
    }
    lives.value--
    if (lives.value <= 0) endGame('gameover')
    else placeStuckBall()
  }

  function rebuildWall() {
    buildBricks()
    bonuses.length = 0
    placeStuckBall()
  }

  function togglePause() {
    if (screen.value === 'playing') {
      screen.value = 'paused'
      audio.stopMusic()
    } else if (screen.value === 'paused') {
      screen.value = 'playing'
      if (audio.musicOn.value) audio.startMusic()
      lastTime = performance.now()
    }
  }

  function backToMenu() {
    screen.value = 'menu'
    audio.stopMusic()
    options.onGameEnd?.()
    balls.length = 0
    bonuses.length = 0
  }

  // -------------------------------------------------------------------------
  // World update
  // -------------------------------------------------------------------------
  function updatePaddle() {
    // Keys take priority; otherwise hand or mouse
    const dir = options.keyDirection()
    if (dir !== 0) {
      paddle.x += dir * PADDLE_KEY_SPEED
    } else {
      const target = options.paddleTarget()
      if (target !== null) paddle.x = target - paddle.w / 2
    }
    paddle.x = Math.max(0, Math.min(W - paddle.w, paddle.x))

    if (ballStuck && balls.length > 0) {
      balls[0].x = paddle.x + paddle.w / 2
      balls[0].y = paddleY - 12
    }
  }

  function hitBrick(nx: number, ny: number, b: Ball) {
    for (const brick of bricks) {
      if (!brick.alive) continue
      if (nx + b.r > brick.x && nx - b.r < brick.x + brick.w && ny + b.r > brick.y && ny - b.r < brick.y + brick.h) {
        brick.alive = false
        bricksLeft.value--
        idleHits = 0
        score.value += brick.points
        sfx.brick()
        if (brick.bonus) {
          bonuses.push({ x: brick.x + brick.w / 2, y: brick.y + brick.h / 2, vy: 2.2, type: brick.bonus })
        }
        // Determine the bounce side
        const overlapX = Math.min(nx + b.r - brick.x, brick.x + brick.w - (nx - b.r))
        const overlapY = Math.min(ny + b.r - brick.y, brick.y + brick.h - (ny - b.r))
        if (overlapX < overlapY) b.vx = -b.vx
        else b.vy = -b.vy
        options.onField?.(bricks.length - bricksLeft.value, bricks.length)
        return
      }
    }
  }

  /** false — the game ended during the update */
  function updateBalls(step: number): boolean {
    const baseSpeed = ballSpeed.value
    for (let i = balls.length - 1; i >= 0; i--) {
      const b = balls[i]
      if (ballStuck && b === balls[0]) continue

      let nx = b.x + b.vx * step
      let ny = b.y + b.vy * step

      // Walls
      if (nx - b.r < 0) {
        nx = b.r
        b.vx = Math.abs(b.vx)
        sfx.wall()
      }
      if (nx + b.r > W) {
        nx = W - b.r
        b.vx = -Math.abs(b.vx)
        sfx.wall()
      }
      if (ny - b.r < 0) {
        ny = b.r
        b.vy = Math.abs(b.vy)
        sfx.wall()
      }

      // Paddle
      if (
        b.vy > 0 &&
        ny + b.r >= paddleY &&
        ny - b.r <= paddleY + PADDLE_H &&
        nx >= paddle.x - b.r &&
        nx <= paddle.x + paddle.w + b.r
      ) {
        ny = paddleY - b.r
        // The bounce angle depends on the hit point
        const hit = (nx - (paddle.x + paddle.w / 2)) / (paddle.w / 2)
        const clamped = Math.max(-1, Math.min(1, hit))
        let angle = -Math.PI / 2 + clamped * (Math.PI / 3)
        if (options.onField && ++idleHits > AIM_AFTER_HITS) {
          const left = bricks.filter((br) => br.alive)
          const br = left[Math.floor(Math.random() * left.length)]
          if (br) angle = Math.atan2(br.y + br.h / 2 - ny, br.x + br.w / 2 - nx)
        }
        const spd = Math.max(baseSpeed * 0.6, Math.hypot(b.vx, b.vy))
        b.vx = Math.cos(angle) * spd
        b.vy = Math.sin(angle) * spd
        sfx.paddle()
        options.onPaddleHit?.()
      }

      hitBrick(nx, ny, b)

      // Ball lost
      if (ny - b.r > fieldH + 20) {
        balls.splice(i, 1)
        if (balls.length === 0) {
          loseLife()
          if (screen.value !== 'playing') return false
        }
        continue
      }

      b.x = nx
      b.y = ny
    }
    return true
  }

  function updateBonuses(step: number) {
    for (let i = bonuses.length - 1; i >= 0; i--) {
      const bo = bonuses[i]
      bo.y += bo.vy * step
      // Caught by the paddle
      if (
        bo.y + 10 >= paddleY &&
        bo.y - 10 <= paddleY + PADDLE_H &&
        bo.x >= paddle.x - 12 &&
        bo.x <= paddle.x + paddle.w + 12
      ) {
        sfx.bonus()
        applyBonus(bo.type)
        bonuses.splice(i, 1)
        continue
      }
      // Missed
      if (bo.y > fieldH + 20) bonuses.splice(i, 1)
    }
  }

  function applyBonus(type: BonusType) {
    if (type === 'bigball') {
      for (const b of balls) {
        b.r = Math.min(24, b.r * 1.7) // radius increased 1.5–2 times
      }
      return
    }
    // multiball: if the ball is still on the paddle, launch it first
    if (ballStuck && balls.length > 0) {
      ballStuck = false
      resetBall(balls[0], ballSpeed.value)
    }
    for (const b of [...balls]) {
      const spd = Math.hypot(b.vx, b.vy) || diffConfig.value.ballSpeed
      for (const delta of [-0.5, 0.5]) {
        if (balls.length >= MAX_BALLS) break
        const ang = Math.atan2(b.vy, b.vx) + delta
        balls.push({ x: b.x, y: b.y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, r: b.r })
      }
    }
  }

  function update(dt: number) {
    updatePaddle()
    if (ballStuck && options.autoLaunchMs !== undefined) {
      stuckMs += dt
      if (stuckMs >= options.autoLaunchMs) launch()
    }
    // dt-normalised step (same speed regardless of FPS)
    const step = dt / (1000 / 60)
    if (!updateBalls(step)) return
    updateBonuses(step)

    // Win condition: all bricks destroyed
    if (bricksLeft.value <= 0 && screen.value === 'playing') {
      if (options.onField) {
        endGame('win')
        return
      }
      wave.value++
      // New round: rebuild the wall and speed up, score bonus
      score.value += 300
      if (wave.value >= WAVES) endGame('win')
      else rebuildWall()
    }
  }

  // -------------------------------------------------------------------------
  // Game loop
  // -------------------------------------------------------------------------
  function loop(time: number) {
    rafId = requestAnimationFrame(loop)
    const dt = Math.min(50, time - lastTime || 16)
    lastTime = time
    fps.value = Math.round(1000 / Math.max(dt, 1))

    if (screen.value === 'playing') update(dt)
    if (ctx) {
      drawArkanoid(
        ctx,
        {
          bricks,
          bonuses,
          balls,
          paddle,
          paddleColor: diffConfig.value.color,
          showLaunchHint: ballStuck && screen.value === 'playing',
          height: fieldH,
          paddleY,
        },
        options.layers,
      )
    }
  }

  function onVisibility() {
    if (document.hidden) {
      audio.stopMusic()
      if (screen.value === 'playing') screen.value = 'paused'
    }
  }

  watch(difficulty, (d) => {
    paddle.w = DIFFICULTIES[d].paddleWidth
  })

  /** Field height from the element proportions; a flying ball stays above the paddle */
  function resizeField() {
    const el = canvasRef.value
    if (!el) return
    if (options.fitHeight && el.clientWidth > 0) {
      fieldH = Math.round(clamp((W * el.clientHeight) / el.clientWidth, H, MAX_FIELD_H))
      paddleY = fieldH - PADDLE_BOTTOM
      for (const b of balls) b.y = Math.min(b.y, paddleY - b.r - 1)
    }
    const dpr = window.devicePixelRatio || 1
    const width = Math.round(W * dpr)
    const height = Math.round(fieldH * dpr)
    // assigning the size clears the canvas, so only when it has changed
    if (ctx && el.width === width && el.height === height) return
    el.width = width
    el.height = height
    ctx = el.getContext('2d')
    ctx?.scale(dpr, dpr)
  }

  onMounted(() => {
    resizeField()
    if (options.fitHeight && canvasRef.value) {
      observer = new ResizeObserver(resizeField)
      observer.observe(canvasRef.value)
    }
    resetPaddle()
    document.addEventListener('visibilitychange', onVisibility)
    // Initial frame in the menu
    buildBricks()
    lastTime = performance.now()
    rafId = requestAnimationFrame(loop)
  })

  onUnmounted(() => {
    // the user left the page in the middle of a game — do not lose the statistics
    options.onGameEnd?.()
    cancelAnimationFrame(rafId)
    observer?.disconnect()
    document.removeEventListener('visibilitychange', onVisibility)
  })

  return {
    screen,
    difficulty,
    diffConfig,
    score,
    lives,
    wave,
    fps,
    ballSpeed,
    sfxOn: audio.sfxOn,
    musicOn: audio.musicOn,
    startGame,
    launch,
    primaryAction,
    togglePause,
    backToMenu,
  }
}
