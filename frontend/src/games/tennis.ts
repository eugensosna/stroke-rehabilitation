/**
 * "Tennis" for the exercise of raising and lowering the hand. The patient's paddle follows the hand, the computer
 * plays on the other side and gets less accurate with every hit of the rally. The game counts the attempt to reach the
 * ball rather than an exact match at the moment of the hit (see exercises/reach.ts): then the paddle itself slides
 * under the ball. One approach of the ball to the patient is one repetition.
 *
 * The scene is computed with the patient on the right; for the left hand only the picture is mirrored.
 */
import { t } from '@/i18n'
import { nearestReach, ReachHistory, type Reach } from '@/exercises/reach'
import type { PlayingHand } from '@/types/exercise'
import { clamp, COLORS, label, lerp, msg, roundRect, Smoothed, type GameScene, type Msg, type SceneInput } from './common'

export const FIELD_W = 800
export const FIELD_H = 500

/** Difficulty level within the bounds of the formulas below (the specialist may allow higher levels) */
const step = (level: number) => clamp(level, 1, 10) - 1

/** Initial values to be tuned with patients, not clinical norms. Lengths in field units, L — level */
export const TENNIS_CONFIG = {
  /** Ball speed, units/s */
  ballSpeed: (L: number) => 240 + 20 * step(L),
  ballR: 12,
  /** Paddle height of the patient and of the computer */
  paddleH: (L: number) => 150 - 7 * step(L),
  compPaddleH: 110,
  paddleW: 18,
  /** Distance from the paddle to the edge of the field */
  paddleMargin: 24,

  /** Aiming error of the computer: initial, largest, growth per hit */
  a0: 10,
  aMax: 140,
  da: (L: number) => 14 - 0.8 * step(L),
  /** Reaction delay of the computer and its growth per hit, s */
  tr0: 0.15,
  dtr: 0.05,
  /** Largest speed of the computer's paddle, units/s */
  vComp: (L: number) => 260 + 15 * step(L),

  /** Help for the patient: see ReachParams */
  tReach: 0.8,
  reachTol: 0.08,
  reachShare: 0.5,
  reachMin: 0.1,
  /** The paddle starts sliding under the ball this long before the hit, s */
  tMagnet: 0.25,
  /** Shortest slide, s: a late one is fast but visible */
  tCatch: 0.12,

  /** Choice of the playing hand, camera frames */
  handDetectFrames: 15,
  handSwitchFrames: 5,

  /** Pause before the serve, s */
  serveDelay: 1.5,
  /** Largest angles of the ball to the horizontal, degrees: after the patient, after the computer, on the serve */
  maxAngle: 40,
  compAngle: 30,
  serveAngle: 15,
  /** Smoothing of the patient's paddle, s */
  tauPaddle: 0.07,
} as const

const C = TENNIS_CONFIG
const RAD = Math.PI / 180
/** x of the ball centre when it touches the paddle of the patient (right) and of the computer (left) */
const PATIENT_X = FIELD_W - C.paddleMargin - C.paddleW - C.ballR
const COMP_X = FIELD_W - PATIENT_X

export interface TennisCallbacks {
  /** Ball hit by the patient; assisted — the paddle slid under the ball */
  onHit(assisted: boolean): void
  /** Ball missed by the patient */
  onMiss(): void
  onComputerHit?(): void
  /** The computer missed */
  onPoint?(): void
  /** The ball bounced off the edge of the field */
  onWall?(): void
}

/** Height at which a ball flying straight from y by dy ends up after bouncing off the edges */
export function foldY(y: number, dy: number): number {
  const lo = C.ballR
  const span = FIELD_H - 2 * lo
  const v = (((y + dy - lo) % (2 * span)) + 2 * span) % (2 * span)
  return lo + (v > span ? 2 * span - v : v)
}

/** Aiming error of the computer that has already hit the ball n times in this rally */
export function computerError(level: number, n: number, rng: () => number): number {
  const sign = rng() < 0.5 ? -1 : 1
  return sign * Math.min(C.aMax, C.a0 + C.da(level) * n) * (0.6 + 0.4 * rng())
}

/** serve — the ball waits; out — it flew past a paddle and leaves the field */
type Phase = 'serve' | 'toPatient' | 'toComputer' | 'out'

export class TennisScene implements GameScene {
  private time = 0
  private level = 1
  private active = false
  private side: PlayingHand = 'right'

  private phase: Phase = 'serve'
  private wait: number = C.serveDelay
  private ball = { x: COMP_X, y: FIELD_H / 2, vx: 0, vy: 0 }

  private readonly history = new ReachHistory(C)
  private reach: Reach = { top: 0.5, bottom: 0.5 }
  private center = 0.5
  /** Paddle position set by the hand alone */
  private readonly handY = new Smoothed(FIELD_H / 2, C.tauPaddle)
  /** Shift of the visible paddle from handY while helping */
  private readonly shift = new Smoothed(0, C.tauPaddle)
  private pull: { from: number; to: number; y: number } | null = null

  private compY = FIELD_H / 2
  /** Hits of the computer in this rally */
  private compHits = 0
  private compPlan = { y: FIELD_H / 2, from: 0 }

  private score = { patient: 0, computer: 0 }
  private flash: { ok: boolean; t: number } | null = null
  private message: Msg = msg('games.tennis.start')

  constructor(
    private readonly callbacks: TennisCallbacks,
    private readonly rng: () => number = Math.random,
  ) {}

  setLevel(level: number) {
    this.level = level
  }

  /** The side is fixed during a series */
  setSide(side: PlayingHand) {
    if (!this.active) this.side = side
  }

  /** The game runs only during a series; every series is a new match */
  setActive(active: boolean) {
    if (active && !this.active) {
      this.score = { patient: 0, computer: 0 }
      this.history.clear()
      this.message = msg('games.tennis.start')
      this.prepareServe()
    }
    this.active = active
  }

  /** Hand in a camera frame: its interval and palm centre in the working range; null — the hand is lost */
  setHand(reach: Reach | null, center: number) {
    // a short loss keeps the last position and the history
    if (!reach) return
    this.reach = reach
    this.center = center
    this.history.push(this.time, reach)
  }

  /** Visible position of the patient's paddle */
  get paddleY() {
    return this.handY.value + this.shift.value
  }

  private get paddleH() {
    return C.paddleH(this.level)
  }

  /** Paddle position for a height in the working range and back */
  private toField(u: number) {
    const h = this.paddleH
    return FIELD_H - h / 2 - clamp(u, 0, 1) * (FIELD_H - h)
  }
  private toRange(y: number) {
    const h = this.paddleH
    return clamp((FIELD_H - h / 2 - y) / (FIELD_H - h), 0, 1)
  }

  /** Time until the ball reaches the paddle line it flies to, s */
  private timeToLine() {
    const b = this.ball
    return ((b.vx > 0 ? PATIENT_X : COMP_X) - b.x) / b.vx
  }

  private prepareServe() {
    this.phase = 'serve'
    this.wait = C.serveDelay
    this.compHits = 0
    this.pull = null
    this.ball = { x: COMP_X, y: this.compY, vx: 0, vy: 0 }
  }

  /** @param dir 1 — towards the patient, −1 — towards the computer */
  private launch(dir: 1 | -1, angleDeg: number) {
    const v = C.ballSpeed(this.level)
    this.ball.vx = dir * v * Math.cos(angleDeg * RAD)
    this.ball.vy = v * Math.sin(angleDeg * RAD)
    this.phase = dir === 1 ? 'toPatient' : 'toComputer'
    if (dir === -1) this.planComputer()
  }

  /** The error is chosen once per approach, so the paddle does not tremble */
  private planComputer() {
    const y = foldY(this.ball.y, this.ball.vy * this.timeToLine())
    const e = computerError(this.level, this.compHits, this.rng)
    const half = C.compPaddleH / 2
    // near an edge the field would stop the paddle and cancel the error, so it goes to the other side
    const outside = y + e < half || y + e > FIELD_H - half
    this.compPlan = {
      y: clamp(outside ? y - e : y + e, half, FIELD_H - half),
      from: this.time + C.tr0 + C.dtr * this.compHits,
    }
  }

  update(dt: number, input: SceneInput) {
    this.time += dt
    if (this.flash && (this.flash.t -= dt) <= 0) this.flash = null
    const playing = this.active && input.state !== 'Paused'
    // a long loss of the hand: the unfinished exchange does not count, the ball is served again
    if (this.active && !playing && this.phase !== 'serve') this.prepareServe()
    if (this.active && !playing) this.history.clear()

    this.movePaddle(dt)
    if (!playing) return
    this.moveComputer(dt)

    if (this.phase === 'serve') {
      this.ball.y = this.compY
      this.wait -= dt
      if (this.wait <= 0) this.launch(1, (2 * this.rng() - 1) * C.serveAngle)
      return
    }
    this.moveBall(dt)
  }

  private movePaddle(dt: number) {
    let target = this.center
    if (this.phase === 'toPatient') {
      // the ball has not moved in this frame yet
      const tHit = this.time - dt + this.timeToLine()
      const y = foldY(this.ball.y, this.ball.vy * this.timeToLine())
      target = nearestReach(this.reach, this.toRange(y))
      if (this.active && !this.pull && tHit - this.time <= C.tMagnet) this.tryPull(y, tHit)
    }
    this.handY.step(this.toField(target), dt)

    const p = this.pull
    if (!p) {
      this.shift.step(0, dt)
      return
    }
    const k = clamp((this.time - p.from) / (p.to - p.from), 0, 1)
    this.shift.reset((p.y - this.handY.value) * k * k * (3 - 2 * k))
    if (k >= 1 && this.phase !== 'toPatient') this.pull = null
  }

  /** The paddle set by the hand alone covers the ball */
  private covers(y: number) {
    return Math.abs(y - this.handY.value) <= this.paddleH / 2 + C.ballR
  }

  /** Starts sliding under the ball if the hand deserves help */
  private tryPull(y: number, tHit: number) {
    if (this.covers(y) || !this.history.helps(this.toRange(y), tHit)) return
    const h = this.paddleH
    // the ball meets the half of the paddle on the side it came from: a shorter way for the paddle
    const goal = y + Math.sign(this.handY.value - y) * (h / 4)
    this.pull = {
      from: this.time,
      to: Math.max(tHit, this.time + C.tCatch),
      y: clamp(goal, h / 2, FIELD_H - h / 2),
    }
  }

  private moveComputer(dt: number) {
    const approaching = this.phase === 'toComputer'
    if (approaching && this.time < this.compPlan.from) return
    // while the ball is away the paddle returns to the middle
    const goal = approaching ? this.compPlan.y : this.phase === 'out' ? this.compY : FIELD_H / 2
    const max = C.vComp(this.level) * dt
    this.compY += clamp(goal - this.compY, -max, max)
  }

  private moveBall(dt: number) {
    const b = this.ball
    const left = this.phase === 'out' ? Infinity : this.timeToLine()
    this.flyBall(Math.min(dt, left))
    if (left <= dt) {
      if (this.phase === 'toPatient') this.atPatient()
      else this.atComputer()
      // a callback may have ended the series
      if (this.active) this.flyBall(dt - left)
    }
    if (this.phase === 'out' && (b.x < -C.ballR || b.x > FIELD_W + C.ballR)) this.prepareServe()
  }

  private flyBall(dt: number) {
    const b = this.ball
    const straight = b.y + b.vy * dt
    b.x += b.vx * dt
    b.y = foldY(b.y, b.vy * dt)
    // at most one bounce per frame: the field is much higher than the way of the ball during a frame
    if (straight < C.ballR || straight > FIELD_H - C.ballR) {
      b.vy = -b.vy
      if (this.phase !== 'out') this.callbacks.onWall?.()
    }
  }

  private atPatient() {
    const y = this.ball.y
    // by the paddle without the help, otherwise every assisted hit would count as an exact one
    const exact = this.covers(y)
    if (!exact && !this.pull) this.tryPull(y, this.time)
    if (!exact && !this.pull) {
      this.score.computer++
      this.phase = 'out'
      this.flash = { ok: false, t: 0.6 }
      this.message = msg('games.tennis.missed')
      this.callbacks.onMiss()
      return
    }
    const hit = clamp((y - this.paddleY) / (this.paddleH / 2), -1, 1)
    this.launch(-1, hit * C.maxAngle)
    this.flash = { ok: true, t: 0.35 }
    this.message = msg('games.tennis.hit')
    this.callbacks.onHit(!exact)
  }

  private atComputer() {
    if (Math.abs(this.ball.y - this.compY) <= C.compPaddleH / 2 + C.ballR) {
      this.compHits++
      this.launch(1, (2 * this.rng() - 1) * C.compAngle)
      this.callbacks.onComputerHit?.()
      return
    }
    this.score.patient++
    this.phase = 'out'
    this.message = msg('games.tennis.point')
    this.callbacks.onPoint?.()
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number) {
    ctx.fillStyle = '#0b1026'
    ctx.fillRect(0, 0, w, h)
    const k = Math.min(w / FIELD_W, h / FIELD_H)
    ctx.save()
    ctx.translate((w - FIELD_W * k) / 2, (h - FIELD_H * k) / 2)
    ctx.scale(k, k)
    ctx.beginPath()
    ctx.rect(0, 0, FIELD_W, FIELD_H)
    ctx.clip()

    ctx.fillStyle = '#111836'
    ctx.fillRect(0, 0, FIELD_W, FIELD_H)
    if (this.flash && !this.flash.ok) {
      ctx.fillStyle = `rgba(185,28,28,${0.35 * this.flash.t})`
      ctx.fillRect(0, 0, FIELD_W, FIELD_H)
    }
    ctx.strokeStyle = 'rgba(226,232,240,0.35)'
    ctx.lineWidth = 4
    ctx.setLineDash([16, 14])
    ctx.beginPath()
    ctx.moveTo(FIELD_W / 2, 0)
    ctx.lineTo(FIELD_W / 2, FIELD_H)
    ctx.stroke()
    ctx.setLineDash([])

    /** Left-hand play mirrors positions, not the texts */
    const mx = (x: number) => (this.side === 'right' ? x : FIELD_W - x)

    // the score stands on the side of its player
    const scoreAt = (x: number, name: string, value: number) => {
      label(ctx, name, mx(x), 28, { size: 22, color: '#e2e8f0' })
      label(ctx, String(value), mx(x), 82, { size: 72, color: '#f8fafc' })
    }
    scoreAt(lerp(FIELD_W / 2, FIELD_W, 0.35), t('games.tennis.you'), this.score.patient)
    scoreAt(lerp(FIELD_W / 2, 0, 0.35), t('games.tennis.computer'), this.score.computer)

    const paddle = (x: number, y: number, height: number, color: string) => {
      ctx.fillStyle = color
      roundRect(ctx, mx(x) - C.paddleW / 2, y - height / 2, C.paddleW, height, C.paddleW / 2)
      ctx.fill()
    }
    const edge = C.paddleMargin + C.paddleW / 2
    paddle(FIELD_W - edge, this.paddleY, this.paddleH, this.flash?.ok ? '#4ade80' : '#38bdf8')
    paddle(edge, this.compY, C.compPaddleH, '#fb923c')

    label(ctx, this.phase === 'serve' && this.active ? t('games.tennis.getReady') : this.message(), FIELD_W / 2, FIELD_H - 36, {
      size: 22,
      color: COLORS.text,
      bg: 'rgba(255,255,255,0.88)',
    })

    // above the message, so that the text never hides the ball
    ctx.fillStyle = '#f8fafc'
    ctx.beginPath()
    ctx.arc(mx(this.ball.x), this.ball.y, C.ballR, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
}
