/**
 * "Arkanoid" for the exercise of moving the hand left and right. The paddle follows the palm centre (u — position
 * on the field); the patient's hand is shown semi-transparently above the paddle. A hit ball is a successful repetition,
 * a missed one is a failed one (the game component reports the result to the exercise).
 * Difficulty level: higher ball speed and a narrower paddle. The game lasts until all bricks are broken; a missed ball
 * does not restore them.
 */
import { clamp, COLORS, label, msg, roundRect, Smoothed, type GameScene, type Msg, type SceneInput } from './common'
import { t } from '@/i18n'
import { drawHandOverlay } from './handOverlay'

/** Virtual field; scaled onto the canvas preserving the aspect ratio */
export const FIELD_W = 800
export const FIELD_H = 500
/** In portrait the field grows in height; it never gets lower than FIELD_H, so there is always time to react */
const FIELD_H_MAX = 1000
export const fieldHeight = (w: number, h: number) => clamp((FIELD_W * h) / w, FIELD_H, FIELD_H_MAX)

const ROWS = 5
const COLS = 10
const BRICK_GAP = 6
const BRICK_TOP = 60
const BRICK_H = 22
const BRICK_W = (FIELD_W - BRICK_GAP * (COLS + 1)) / COLS
/** Distance from the paddle to the bottom of the field */
const PADDLE_BOTTOM = 36
const PADDLE_H = 16
const BALL_R = 10
const ROW_COLORS = ['#f472b6', '#fb7185', '#fb923c', '#facc15', '#4ade80']
/** Pause before the ball is launched automatically, s (the patient does not need buttons) */
const LAUNCH_DELAY = 1.2
/** After this many hits in a row without a broken brick the paddle sends the ball to one of the remaining bricks */
export const AIM_AFTER_HITS = 3

interface Brick {
  x: number
  y: number
  alive: boolean
  color: string
}

export interface ArkanoidCallbacks {
  /** Ball hit by the paddle */
  onHit(): void
  /** Ball missed */
  onMiss(): void
  /** Broken bricks and their total number: a new field or one more brick */
  onField?(cleared: number, total: number): void
}

/** Paddle width at level L (virtual pixels) */
export const paddleWidth = (level: number) => clamp(170 - 9 * (level - 1), 90, 170)
/** Ball speed at level L (virtual pixels per second) */
export const ballSpeed = (level: number) => clamp(260 + 22 * (level - 1), 260, 480)

export class ArkanoidScene implements GameScene {
  private bricks: Brick[] = []
  private level = 1
  private active = false
  private readonly paddleX = new Smoothed(FIELD_W / 2, 0.06)
  private fieldH = FIELD_H
  private ball = { x: FIELD_W / 2, y: FIELD_H - PADDLE_BOTTOM - BALL_R, vx: 0, vy: 0, stuck: true, wait: LAUNCH_DELAY }
  private hand: { x: number; y: number }[] | null = null
  private flash: { ok: boolean; t: number } | null = null
  /** Paddle hits since the last broken brick */
  private idleHits = 0
  private message: Msg = msg('games.arkanoid.start')

  constructor(
    private readonly callbacks: ArkanoidCallbacks,
    private readonly rng: () => number = Math.random,
  ) {
    this.buildWall()
  }

  private get paddleY() {
    return this.fieldH - PADDLE_BOTTOM
  }

  /** Canvas size changed (e.g. the tablet was turned): a flying ball stays above the paddle */
  private resize(w: number, h: number) {
    const next = fieldHeight(w, h)
    if (next === this.fieldH) return
    this.fieldH = next
    const rest = this.paddleY - BALL_R
    this.ball.y = this.ball.stuck ? rest : Math.min(this.ball.y, rest - 1)
  }

  setLevel(level: number) {
    this.level = level
  }

  /** The game runs only during a series (not on the start and result screens) */
  setActive(active: boolean) {
    if (active && !this.active) {
      this.buildWall()
      this.stickBall()
      this.idleHits = 0
      this.message = msg('games.arkanoid.start')
    }
    this.active = active
  }

  setHand(points: { x: number; y: number }[] | null) {
    this.hand = points
  }

  private buildWall() {
    this.bricks = []
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        this.bricks.push({
          x: BRICK_GAP + c * (BRICK_W + BRICK_GAP),
          y: BRICK_TOP + r * (BRICK_H + BRICK_GAP),
          alive: true,
          color: ROW_COLORS[r % ROW_COLORS.length],
        })
      }
    }
    this.reportField()
  }

  private get cleared() {
    return this.bricks.filter((br) => !br.alive).length
  }

  private reportField() {
    this.callbacks.onField?.(this.cleared, this.bricks.length)
  }

  /** Direction from the ball to a random remaining brick */
  private aim(): number {
    const left = this.bricks.filter((br) => br.alive)
    const br = left[Math.min(left.length - 1, Math.floor(this.rng() * left.length))]!
    return Math.atan2(br.y + BRICK_H / 2 - this.ball.y, br.x + BRICK_W / 2 - this.ball.x)
  }

  private stickBall() {
    this.ball = { x: this.paddleX.value, y: this.paddleY - BALL_R, vx: 0, vy: 0, stuck: true, wait: LAUNCH_DELAY }
  }

  private launch() {
    const a = -Math.PI / 2 + (this.rng() - 0.5) * 0.7
    const v = ballSpeed(this.level)
    this.ball.vx = Math.cos(a) * v
    this.ball.vy = Math.sin(a) * v
    this.ball.stuck = false
  }

  update(dt: number, input: SceneInput) {
    const pw = paddleWidth(this.level)
    // u — palm position in the working range → paddle centre
    this.paddleX.step(pw / 2 + clamp(input.u, 0, 1) * (FIELD_W - pw), dt)
    if (this.flash) {
      this.flash.t -= dt
      if (this.flash.t <= 0) this.flash = null
    }
    if (!this.active || input.state === 'Paused' || !input.handPos) {
      if (this.ball.stuck) this.ball.x = this.paddleX.value
      return
    }

    const b = this.ball
    if (b.stuck) {
      b.x = this.paddleX.value
      b.y = this.paddleY - BALL_R
      b.wait -= dt
      if (b.wait <= 0) this.launch()
      return
    }

    // several substeps so that a fast ball does not skip bricks
    const steps = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vy) * dt) / 8))
    const h = dt / steps
    for (let i = 0; i < steps; i++) {
      if (this.stepBall(h, pw)) return
    }
  }

  /** true — the ball was missed (no further substeps needed) */
  private stepBall(dt: number, pw: number): boolean {
    const b = this.ball
    b.x += b.vx * dt
    b.y += b.vy * dt
    if (b.x < BALL_R) {
      b.x = BALL_R
      b.vx = Math.abs(b.vx)
    }
    if (b.x > FIELD_W - BALL_R) {
      b.x = FIELD_W - BALL_R
      b.vx = -Math.abs(b.vx)
    }
    if (b.y < BALL_R) {
      b.y = BALL_R
      b.vy = Math.abs(b.vy)
    }

    // paddle
    const px = this.paddleX.value - pw / 2
    if (b.vy > 0 && b.y + BALL_R >= this.paddleY && b.y - BALL_R <= this.paddleY + PADDLE_H && b.x >= px - BALL_R && b.x <= px + pw + BALL_R) {
      b.y = this.paddleY - BALL_R
      const hit = clamp((b.x - this.paddleX.value) / (pw / 2), -1, 1)
      // without help the last bricks could take minutes
      const a = ++this.idleHits > AIM_AFTER_HITS ? this.aim() : -Math.PI / 2 + hit * (Math.PI / 3)
      const v = ballSpeed(this.level)
      b.vx = Math.cos(a) * v
      b.vy = Math.sin(a) * v
      this.flash = { ok: true, t: 0.35 }
      this.message = msg('games.arkanoid.hit')
      this.callbacks.onHit()
    }

    // bricks
    for (const br of this.bricks) {
      if (!br.alive) continue
      if (b.x + BALL_R > br.x && b.x - BALL_R < br.x + BRICK_W && b.y + BALL_R > br.y && b.y - BALL_R < br.y + BRICK_H) {
        br.alive = false
        this.idleHits = 0
        const ox = Math.min(b.x + BALL_R - br.x, br.x + BRICK_W - (b.x - BALL_R))
        const oy = Math.min(b.y + BALL_R - br.y, br.y + BRICK_H - (b.y - BALL_R))
        if (ox < oy) b.vx = -b.vx
        else b.vy = -b.vy
        this.reportField()
        break
      }
    }
    if (this.bricks.every((br) => !br.alive)) {
      this.message = msg('games.arkanoid.cleared')
      this.active = false
      this.stickBall()
      return true
    }

    // missed
    if (b.y - BALL_R > this.fieldH) {
      this.flash = { ok: false, t: 0.6 }
      this.message = msg('games.arkanoid.missed')
      this.callbacks.onMiss()
      this.stickBall()
      return true
    }
    return false
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, input: SceneInput) {
    this.resize(w, h)
    ctx.fillStyle = '#0b1026'
    ctx.fillRect(0, 0, w, h)
    // the field is fitted into the canvas
    const k = Math.min(w / FIELD_W, h / this.fieldH)
    const ox = (w - FIELD_W * k) / 2
    const oy = (h - this.fieldH * k) / 2
    ctx.save()
    ctx.translate(ox, oy)
    ctx.scale(k, k)

    ctx.fillStyle = '#111836'
    ctx.fillRect(0, 0, FIELD_W, this.fieldH)
    if (this.flash && !this.flash.ok) {
      ctx.fillStyle = `rgba(185,28,28,${0.35 * this.flash.t})`
      ctx.fillRect(0, 0, FIELD_W, this.fieldH)
    }

    for (const br of this.bricks) {
      if (!br.alive) continue
      ctx.fillStyle = br.color
      roundRect(ctx, br.x, br.y, BRICK_W, BRICK_H, 5)
      ctx.fill()
    }

    this.drawHand(ctx)

    // paddle
    const pw = paddleWidth(this.level)
    const px = this.paddleX.value - pw / 2
    ctx.fillStyle = this.flash?.ok ? COLORS.success : '#38bdf8'
    roundRect(ctx, px, this.paddleY, pw, PADDLE_H, PADDLE_H / 2)
    ctx.fill()

    // ball
    ctx.fillStyle = '#f8fafc'
    ctx.beginPath()
    ctx.arc(this.ball.x, this.ball.y, BALL_R, 0, Math.PI * 2)
    ctx.fill()

    label(ctx, t('games.arkanoid.stats', { n: this.cleared, total: this.bricks.length }), 12, 24, {
      size: 18,
      align: 'left',
      color: '#e2e8f0',
    })
    const text = !input.handPos
      ? t('games.arkanoid.placeHand')
      : this.ball.stuck && this.active
        ? t('games.arkanoid.getReady')
        : this.message()
    label(ctx, text, FIELD_W / 2, BRICK_TOP + ROWS * (BRICK_H + BRICK_GAP) + 34, {
      size: 22,
      color: COLORS.text,
      bg: 'rgba(255,255,255,0.88)',
    })
    ctx.restore()
  }

  /** The patient's hand above the paddle (palm centre above the paddle centre) */
  private drawHand(ctx: CanvasRenderingContext2D) {
    drawHandOverlay(ctx, this.hand, this.paddleX.value, this.paddleY - 110)
  }
}
