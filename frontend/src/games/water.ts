/**
 * "Fill the glass" for the rotation of the hand: the patient holds a jug by its handle, turns the hand and fills a glass
 * up to the mark, then turns the hand back. One glass is one repetition.
 */
import { t } from '@/i18n'
import { clamp, COLORS, label, lerp, msg, roundRect, type GameScene, type Msg, type SceneInput } from './common'

export const FIELD_W = 800
export const FIELD_H = 500

/** Difficulty level within the bounds of the formulas below (the specialist may allow higher levels) */
const bounded = (level: number) => clamp(level, 1, 10)

/** Initial values to be tuned with patients, not clinical norms. A full glass is 1, L — level */
export const WATER_CONFIG = {
  /** Tilt u at which the water starts and how much lower it stops */
  uFlow: 0.4,
  hFlow: 0.08,
  /** Strongest stream, 1/s: at level 1 a full glass takes 5 s */
  qMax: (L: number) => 0.2 + 0.015 * (bounded(L) - 1),
  /** Weakest stream, share of qMax: between the two thresholds the water trickles instead of flickering */
  qMinShare: 0.05,
  /** Height of the mark and half of the band around it */
  mark: { min: 0.4, max: 0.85 },
  tol: (L: number) => 0.1 - 0.006 * (bounded(L) - 1),
  /** How long the jug is held upright, s */
  settleS: 0.7,

  /** Overfilled glasses in a row until the help and successful ones until its end */
  helpAfter: 2,
  helpOff: 3,
  /** With the help the stream near the mark is this many times weaker and the band this many times wider */
  helpSlow: 2,
  helpTol: 1.3,
  /** The stream is weaker from this distance below the mark */
  helpZone: 0.2,

  /** The result stays on the screen, s */
  resultS: 1.6,
  /** Sound of the pouring water: a short tone every soundS, its pitch follows the level, Hz */
  soundS: 0.2,
  soundHz: { min: 300, max: 700 },
} as const

const C = WATER_CONFIG

/** What became of one glass */
export interface GlassResult {
  success: boolean
  assisted: boolean
  /** Level minus the mark, fraction of the glass */
  fillError: number
  /** How many times the water was started */
  pourCount: number
}

export interface WaterCallbacks {
  onResult(result: GlassResult): void
  /** A new glass may be filled: the hand is in its starting position */
  onReady?(): void
  /** Water is flowing; called every soundS with the pitch of the level */
  onPour?(hz: number): void
}

export interface Glass {
  mark: number
  tol: number
  level: number
  assisted: boolean
  pours: number
}

/** 'rest' — the hand has to return to the starting position first, 'pour' — filling, 'result' — the result is shown */
type Phase = 'rest' | 'pour' | 'result'

// geometry of the scene, field units
const GLASS = { x: FIELD_W / 2, top: 272, bottom: 438, wTop: 128, wBottom: 100 }
const SPOUT_Y = 178
const TABLE_Y = 442
/** Tilt of the drawn jug at u = 1, rad */
const MAX_TILT = (58 * Math.PI) / 180

export class WaterScene implements GameScene {
  private time = 0
  private difficulty = 1
  private active = false
  private total = 0
  private done = 0
  private phase: Phase = 'rest'
  private glass: Glass
  private hand = false
  private flowing = false
  /** Current stream, 1/s */
  private q = 0
  private settled = 0
  private resultT = 0
  private success = false
  private soundWait = 0
  private overfilled = 0
  private filled = 0
  private help = false
  /** Side of the screen to which the jug is tilted: −1 — left */
  private side: 1 | -1 = -1

  constructor(
    private readonly callbacks: WaterCallbacks,
    private readonly rng: () => number = Math.random,
  ) {
    this.glass = this.newGlass()
  }

  setLevel(level: number) {
    this.difficulty = level
  }

  /** @param side side of the screen to which the hand turns: −1 — left, 1 — right */
  setSide(side: 1 | -1) {
    this.side = side
  }

  /** @param present false — no hand: the water stops at once, the level is kept */
  setHand(present: boolean) {
    this.hand = present
    if (!present) this.stop()
  }

  /** The game runs only during a series. @param total number of glasses in it */
  setActive(active: boolean, total = this.total) {
    if (active && !this.active) {
      this.total = total
      this.done = 0
      this.overfilled = 0
      this.filled = 0
      this.help = false
      this.nextGlass()
    }
    this.active = active
    if (!active) this.stop()
  }

  private newGlass(): Glass {
    return {
      mark: lerp(C.mark.min, C.mark.max, this.rng()),
      tol: C.tol(this.difficulty) * (this.help ? C.helpTol : 1),
      level: 0,
      assisted: this.help,
      pours: 0,
    }
  }

  private nextGlass() {
    this.glass = this.newGlass()
    this.phase = 'rest'
    this.stop()
  }

  private stop() {
    this.flowing = false
    this.q = 0
    this.settled = 0
  }

  update(dt: number, { u, thetaR, state }: SceneInput) {
    this.time += dt
    if (this.phase === 'result') {
      this.resultT += dt
      // the surplus runs down the glass
      if (!this.success) this.glass.level = Math.max(this.glass.mark, this.glass.level - 0.15 * dt)
      if (this.active && this.resultT >= C.resultS) this.nextGlass()
      return
    }
    if (!this.active) return
    if (!this.hand || state === 'Paused') {
      this.stop()
      return
    }
    if (this.phase === 'rest') {
      if (u >= thetaR) return
      this.phase = 'pour'
      this.callbacks.onReady?.()
    }
    this.pour(dt, u)
    if (this.glass.level > this.glass.mark + this.glass.tol) this.finish(false)
    else if (u < thetaR && this.glass.level >= this.glass.mark - this.glass.tol) {
      this.settled += dt
      if (this.settled >= C.settleS) this.finish(true)
    } else this.settled = 0
  }

  private pour(dt: number, u: number) {
    const g = this.glass
    const flowing = this.flowing ? u >= C.uFlow - C.hFlow : u > C.uFlow
    if (flowing && !this.flowing) {
      g.pours++
      this.soundWait = 0
    }
    this.flowing = flowing
    this.q = flowing ? C.qMax(this.difficulty) * Math.max(C.qMinShare, (u - C.uFlow) / (1 - C.uFlow)) : 0
    if (!flowing) return
    if (g.assisted && g.level > g.mark - C.helpZone) this.q /= C.helpSlow
    g.level = Math.min(1, g.level + this.q * dt)
    this.soundWait -= dt
    if (this.soundWait <= 0) {
      this.soundWait += C.soundS
      this.callbacks.onPour?.(lerp(C.soundHz.min, C.soundHz.max, g.level))
    }
  }

  private finish(success: boolean) {
    const { level, mark, assisted, pours } = this.glass
    this.stop()
    this.phase = 'result'
    this.resultT = 0
    this.success = success
    this.done++
    if (success) {
      this.overfilled = 0
      if (this.help && ++this.filled >= C.helpOff) this.help = false
    } else {
      this.filled = 0
      if (++this.overfilled >= C.helpAfter) this.help = true
    }
    if (!this.help) this.filled = 0
    // the last glass stays on the screen
    if (this.done >= this.total) this.active = false
    this.callbacks.onResult({ success, assisted: success && assisted, fillError: level - mark, pourCount: pours })
  }

  /** What the patient has to do now */
  private message(u: number, thetaR: number): { text: Msg; color: string } {
    const { level, mark, tol } = this.glass
    if (this.phase === 'result') {
      return this.success ? { text: msg('games.water.filled'), color: COLORS.success } : { text: msg('games.water.overfilled'), color: COLORS.warning }
    }
    if (this.phase === 'rest') return { text: msg('games.water.rest'), color: COLORS.text }
    if (level >= mark - tol) return u < thetaR ? { text: msg('games.water.hold'), color: COLORS.success } : { text: msg('games.water.back'), color: COLORS.accent }
    if (level > 0 && !this.flowing) return { text: msg('games.water.more'), color: COLORS.text }
    return { text: msg('games.water.pour'), color: COLORS.text }
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, { u, thetaR }: Pick<SceneInput, 'u' | 'thetaR'>) {
    ctx.fillStyle = '#e0f2fe'
    ctx.fillRect(0, 0, w, h)
    const k = Math.min(w / FIELD_W, h / FIELD_H)
    ctx.save()
    ctx.translate((w - FIELD_W * k) / 2, (h - FIELD_H * k) / 2)
    ctx.scale(k, k)

    ctx.fillStyle = '#d6a774'
    ctx.fillRect(-FIELD_W, TABLE_Y, FIELD_W * 3, FIELD_H)
    ctx.fillStyle = '#b07d4b'
    ctx.fillRect(-FIELD_W, TABLE_Y, FIELD_W * 3, 6)

    if (this.q > 0) this.drawStream(ctx)
    this.drawGlass(ctx)
    this.drawJug(ctx, u)

    const bg = 'rgba(255,255,255,0.92)'
    if (this.active || this.phase === 'result') {
      const { text, color } = this.message(u, thetaR)
      label(ctx, text(), FIELD_W / 2, 474, { size: 26, color, bg })
    }
    if (this.glass.assisted) label(ctx, t('games.water.help'), 20, 28, { size: 22, color: COLORS.accent, align: 'left', bg })
    ctx.restore()
  }

  private drawStream(ctx: CanvasRenderingContext2D) {
    const width = 4 + 12 * clamp(this.q / C.qMax(10), 0, 1)
    const y = levelY(this.glass.level)
    ctx.strokeStyle = '#38bdf8'
    ctx.lineWidth = width
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(GLASS.x, SPOUT_Y)
    ctx.quadraticCurveTo(GLASS.x + this.side * 5, SPOUT_Y + 40, GLASS.x + this.side * 5 + Math.sin(this.time * 18) * 1.5, Math.max(y, SPOUT_Y + 50))
    ctx.stroke()
  }

  private drawGlass(ctx: CanvasRenderingContext2D) {
    const { level, mark, tol } = this.glass
    const wall = (y: number) => lerp(GLASS.wBottom, GLASS.wTop, (GLASS.bottom - y) / (GLASS.bottom - GLASS.top)) / 2
    const shape = (top: number) => {
      ctx.beginPath()
      ctx.moveTo(GLASS.x - wall(top), top)
      ctx.lineTo(GLASS.x - wall(GLASS.bottom), GLASS.bottom)
      ctx.lineTo(GLASS.x + wall(GLASS.bottom), GLASS.bottom)
      ctx.lineTo(GLASS.x + wall(top), top)
    }
    ctx.fillStyle = 'rgba(255,255,255,0.75)'
    shape(GLASS.top)
    ctx.fill()

    // the band is seen both through the water and beside the glass
    const [yHigh, yLow, yMark] = [levelY(mark + tol), levelY(mark - tol), levelY(mark)]
    const half = GLASS.wTop / 2 + 46
    ctx.fillStyle = 'rgba(34,197,94,0.3)'
    ctx.fillRect(GLASS.x - half, yHigh, half * 2, yLow - yHigh)
    if (level > 0) {
      const y = levelY(level)
      ctx.fillStyle = 'rgba(14,165,233,0.65)'
      shape(y)
      ctx.fill()
      ctx.strokeStyle = '#0369a1'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(GLASS.x - wall(y), y)
      ctx.lineTo(GLASS.x + wall(y), y)
      ctx.stroke()
    }
    ctx.strokeStyle = COLORS.success
    ctx.lineWidth = 2
    ctx.strokeRect(GLASS.x - half, yHigh, half * 2, yLow - yHigh)
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.moveTo(GLASS.x - half, yMark)
    ctx.lineTo(GLASS.x + half, yMark)
    ctx.stroke()

    ctx.strokeStyle = '#475569'
    ctx.lineWidth = 5
    ctx.lineJoin = 'round'
    shape(GLASS.top)
    ctx.stroke()

    if (this.phase === 'result') {
      if (this.success) this.drawTick(ctx, 1)
      else this.drawSurplus(ctx, wall)
    } else if (this.settled > 0) this.drawTick(ctx, this.settled / C.settleS)
  }

  /** Circle that closes while the jug is held upright; the tick appears at the end */
  private drawTick(ctx: CanvasRenderingContext2D, part: number) {
    const [x, y] = [GLASS.x + 175, 330]
    ctx.lineCap = 'round'
    ctx.lineWidth = 10
    ctx.strokeStyle = '#cbd5e1'
    ctx.beginPath()
    ctx.arc(x, y, 34, 0, Math.PI * 2)
    ctx.stroke()
    ctx.strokeStyle = COLORS.success
    ctx.beginPath()
    ctx.arc(x, y, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * part)
    ctx.stroke()
    if (part < 1) return
    ctx.beginPath()
    ctx.moveTo(x - 15, y + 1)
    ctx.lineTo(x - 4, y + 13)
    ctx.lineTo(x + 16, y - 11)
    ctx.stroke()
  }

  private drawSurplus(ctx: CanvasRenderingContext2D, wall: (y: number) => number) {
    const part = clamp(this.resultT / C.resultS, 0, 1)
    ctx.save()
    ctx.globalAlpha = 1 - part * 0.6
    ctx.fillStyle = '#38bdf8'
    for (const [side, delay] of [[-1, 0], [1, 0.12], [-1, 0.3], [1, 0.42]] as const) {
      const p = clamp((part - delay) / 0.5, 0, 1)
      if (p <= 0) continue
      const y = lerp(GLASS.top, GLASS.bottom - 6, p)
      ctx.beginPath()
      ctx.ellipse(GLASS.x + side * (wall(y) + 6), y, 5, 9, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.beginPath()
    ctx.ellipse(GLASS.x, GLASS.bottom + 4, 60 + 60 * part, 5, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  /** The jug turns about the tip of its spout, so the water always falls into the glass */
  private drawJug(ctx: CanvasRenderingContext2D, u: number) {
    ctx.save()
    ctx.translate(GLASS.x, SPOUT_Y)
    // drawn for a tilt to the left: the spout is on the left and the handle on the right
    ctx.scale(-this.side, 1)
    ctx.rotate(-MAX_TILT * clamp(u, 0, 1))
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    for (const [color, width] of [['#1e3a8a', 20], ['#60a5fa', 12]] as const) {
      ctx.strokeStyle = color
      ctx.lineWidth = width
      ctx.beginPath()
      ctx.moveTo(142, 10)
      ctx.bezierCurveTo(196, 6, 196, 72, 140, 68)
      ctx.stroke()
    }
    ctx.fillStyle = '#93c5fd'
    ctx.strokeStyle = '#1e3a8a'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(34, -8)
    ctx.lineTo(140, -8)
    ctx.quadraticCurveTo(156, 40, 142, 84)
    ctx.lineTo(46, 84)
    ctx.quadraticCurveTo(30, 50, 34, 24)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = 'rgba(255,255,255,0.55)'
    roundRect(ctx, 52, 8, 9, 60, 4)
    ctx.fill()
    ctx.restore()
  }
}

/** Water level → y on the field; a full glass has a small gap below its rim */
const levelY = (level: number) => lerp(GLASS.bottom, GLASS.top + 8, level)
