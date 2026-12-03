/**
 * "Safe" — thumb opposition (table 2.1). The combination of the safe is a sequence of fingers: the finger to be
 * touched with the thumb glows on the drawn hand, u moves the thumb towards its tip. Correct touches open the
 * lock one step after another. Touching another finger is shown as a hint and does not spoil the combination.
 */
import type { Finger, OpposedFinger } from '@/model/config'
import { t } from '@/i18n'
import {
  clamp,
  COLORS,
  label,
  lerp,
  msg,
  roundRect,
  Smoothed,
  type GameScene,
  type Msg,
  type SceneInput,
} from './common'

export const COMBINATION_LENGTH = 4

/** Finger colours, the same on the hand and on the combination lamps */
const FINGER_COLORS: Record<OpposedFinger, string> = {
  2: '#f59e0b',
  3: '#22c55e',
  4: '#3b82f6',
  5: '#a855f7',
}

/**
 * Random combination of the given fingers. The same finger is never required twice in a row (also after `prev`)
 * if there is more than one finger, so that the patient always changes the finger.
 */
export function randomCombination(
  fingers: readonly OpposedFinger[],
  prev: OpposedFinger | null = null,
  length = COMBINATION_LENGTH,
  rng: () => number = Math.random,
): OpposedFinger[] {
  const out: OpposedFinger[] = []
  let last = prev
  while (fingers.length > 0 && out.length < length) {
    const choice = fingers.length > 1 ? fingers.filter((k) => k !== last) : fingers
    last = choice[Math.min(choice.length - 1, Math.floor(rng() * choice.length))]!
    out.push(last)
  }
  return out
}

interface Pt {
  x: number
  y: number
}

/** Hand drawing in units of the hand size: the thumb is on the left, the palm faces the viewer */
const BASE: Record<OpposedFinger, Pt> = {
  2: { x: -0.3, y: -0.1 },
  3: { x: -0.08, y: -0.16 },
  4: { x: 0.14, y: -0.12 },
  5: { x: 0.35, y: 0 },
}
const TIP: Record<OpposedFinger, Pt> = {
  2: { x: -0.42, y: -0.78 },
  3: { x: -0.1, y: -0.92 },
  4: { x: 0.22, y: -0.82 },
  5: { x: 0.53, y: -0.56 },
}
const THUMB_BASE: Pt = { x: -0.3, y: 0.36 }
const THUMB_TIP: Pt = { x: -0.86, y: -0.06 }
const OPPOSED: OpposedFinger[] = [2, 3, 4, 5]

export class SafeScene implements GameScene {
  private combination: OpposedFinger[] = []
  private step = 0
  /** The touch is counted, but the fingers have not opened yet */
  private counted = false
  private wrong: OpposedFinger | null = null
  private thumbRight = false
  private opened = 0
  /** Open door, 1 → 0 */
  private open = 0
  private readonly dial = new Smoothed(0, 0.2)
  private time = 0
  private message: Msg = msg('games.safe.start')

  /** Finger to be touched now */
  get target(): OpposedFinger | null {
    return this.combination[this.step] ?? null
  }

  get openedCount(): number {
    return this.opened
  }

  setCombination(combination: OpposedFinger[]) {
    this.combination = combination
    this.step = 0
    this.counted = false
    this.dial.reset(0)
  }

  /** The drawn hand has the thumb on the same side of the screen as the patient's hand */
  setLayout(thumbRight: boolean) {
    this.thumbRight = thumbRight
  }

  setWrongFinger(k: Finger | null) {
    this.wrong = k === null || k === 1 ? null : k
  }

  onGoalReached() {
    this.message = msg('games.safe.hold')
  }

  /** Touch counted — the fingers may be opened */
  onSuccess() {
    this.counted = true
    this.message = msg('games.safe.release')
  }

  /**
   * The fingers have opened: after a successful repetition the next finger of the combination is shown.
   * @returns true — the whole combination is done and the safe is open
   */
  onRepetitionEnd(success: boolean): boolean {
    this.counted = false
    if (!success) return false
    this.step++
    if (this.step < this.combination.length) {
      this.message = msg('games.safe.good')
      return false
    }
    this.opened++
    this.open = 1
    this.message = msg('games.safe.opened')
    return true
  }

  onFail() {
    this.message = msg('games.safe.retry')
  }

  onPaused() {
    this.wrong = null
    this.counted = false
    this.message = msg('games.safe.start')
  }

  update(dt: number) {
    this.time += dt
    this.dial.step(this.step + (this.counted ? 1 : 0), dt)
    this.open = Math.max(0, this.open - dt / 2.5)
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, input: SceneInput) {
    const bg = ctx.createLinearGradient(0, 0, 0, h)
    bg.addColorStop(0, '#e0e7ff')
    bg.addColorStop(1, '#c7d2fe')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, w, h)

    const unit = Math.min(w * 0.23, h * 0.36)
    this.drawSafe(ctx, w * 0.27, h * 0.58, Math.min(w * 0.4, h * 0.66))
    this.drawHand(ctx, w * 0.73, h * 0.66, unit, input)

    const wrong = this.wrong
    const text =
      wrong && this.target
        ? t('games.safe.wrong', { x: t(`fingers.${wrong}`), y: t(`fingers.${this.target}`) })
        : this.message()
    label(ctx, text, w / 2, h * 0.08 + 8, {
      size: Math.min(26, w * 0.027),
      color: wrong ? COLORS.danger : COLORS.text,
      bg: 'rgba(255,255,255,0.9)',
    })
    label(ctx, t('games.safe.openedCount', { n: this.opened }), w * 0.27, h * 0.95, {
      size: Math.min(22, w * 0.024),

      bg: 'rgba(255,255,255,0.88)',
    })
  }

  private drawSafe(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
    const x = cx - size / 2
    const y = cy - size / 2
    ctx.fillStyle = '#334155'
    roundRect(ctx, x, y, size, size, size * 0.06)
    ctx.fill()
    const m = size * 0.07
    const inner = size - 2 * m
    // inside of the safe: visible while the door is open
    ctx.fillStyle = '#0f172a'
    roundRect(ctx, x + m, y + m, inner, inner, size * 0.04)
    ctx.fill()
    if (this.open > 0) {
      label(ctx, '💎', cx + inner * 0.15, cy + inner * 0.1, { size: size * 0.3 })
    }
    // the door turns on its left hinges: its visible width shrinks
    const swing = Math.sin(Math.min(1, this.open * 2) * (Math.PI / 2))
    const doorW = inner * (1 - 0.75 * swing)
    ctx.fillStyle = '#64748b'
    roundRect(ctx, x + m, y + m, doorW, inner, size * 0.04)
    ctx.fill()
    if (swing > 0.05) return

    // combination lamps: one per touch, in the colour of the finger
    const n = this.combination.length
    const gap = inner / (n + 1)
    this.combination.forEach((k, i) => {
      const lx = x + m + gap * (i + 1)
      const ly = y + m + inner * 0.24
      const r = Math.min(gap * 0.42, inner * 0.11)
      const done = i < this.step || (this.counted && i === this.step)
      const current = !done && i === this.step
      ctx.beginPath()
      ctx.arc(lx, ly, r, 0, Math.PI * 2)
      ctx.fillStyle = done ? COLORS.success : current ? FINGER_COLORS[k] : '#cbd5e1'
      ctx.fill()
      if (current) {
        ctx.lineWidth = 4
        ctx.strokeStyle = '#fff'
        ctx.stroke()
      }
      label(ctx, done ? '✓' : String(i + 1), lx, ly, {
        size: r,
        color: done || current ? '#fff' : COLORS.muted,
      })
    })

    // dial turns with every step of the combination
    const dx = x + m + inner / 2
    const dy = y + m + inner * 0.64
    const dr = inner * 0.23
    ctx.fillStyle = '#e2e8f0'
    ctx.beginPath()
    ctx.arc(dx, dy, dr, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = COLORS.text
    ctx.lineWidth = 3
    const a0 = this.dial.value * (Math.PI / 2) - Math.PI / 2
    for (let i = 0; i < 12; i++) {
      const a = a0 + (i * Math.PI) / 6
      ctx.beginPath()
      ctx.moveTo(
        dx + Math.cos(a) * dr * (i === 0 ? 0.35 : 0.82),
        dy + Math.sin(a) * dr * (i === 0 ? 0.35 : 0.82),
      )
      ctx.lineTo(dx + Math.cos(a) * dr * 0.95, dy + Math.sin(a) * dr * 0.95)
      ctx.stroke()
    }
  }

  private drawHand(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    s: number,
    input: SceneInput,
  ) {
    const dir = this.thumbRight ? -1 : 1
    const pt = (p: Pt): Pt => ({ x: cx + p.x * s * dir, y: cy + p.y * s })
    const target = this.target
    const u = clamp(input.u, 0, 1)
    const reached = input.state === 'Holding' || input.state === 'Returning'
    const skin = '#f5cfae'

    ctx.save()
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'

    /** The touched finger bends slightly towards the thumb */
    const tips = {} as Record<OpposedFinger, Pt>
    for (const k of OPPOSED) {
      const bend = k === target ? 0.3 * u : 0
      tips[k] = { x: lerp(TIP[k].x, -0.25, bend), y: lerp(TIP[k].y, 0.05, bend) }
    }
    const stroke = (pts: Pt[], width: number, color: string) => {
      ctx.strokeStyle = color
      ctx.lineWidth = width
      ctx.beginPath()
      pts.map(pt).forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)))
      ctx.stroke()
    }
    // outline first, then the fill, so that the fingers and the palm form one shape
    for (const [extra, color] of [
      [6, '#b98b66'],
      [0, skin],
    ] as const) {
      for (const k of OPPOSED)
        stroke([{ x: BASE[k].x * 0.9, y: 0.25 }, BASE[k], tips[k]], s * 0.19 + extra, color)
      const a = pt({ x: -0.4, y: -0.12 })
      const b = pt({ x: 0.45, y: 0.62 })
      ctx.fillStyle = color
      roundRect(
        ctx,
        Math.min(a.x, b.x) - extra / 2,
        a.y - extra / 2,
        Math.abs(b.x - a.x) + extra,
        b.y - a.y + extra,
        s * 0.2,
      )
      ctx.fill()
    }

    // fingertips: the target glows, the wrongly touched one is red
    for (const k of OPPOSED) {
      const p = pt(tips[k])
      const isTarget = k === target
      const isWrong = k === this.wrong
      if (!isTarget && !isWrong) continue
      if (isTarget) {
        ctx.globalAlpha = 0.35 + 0.2 * Math.sin(this.time * 5)
        ctx.fillStyle = FINGER_COLORS[k]
        ctx.beginPath()
        ctx.arc(p.x, p.y, s * 0.2, 0, Math.PI * 2)
        ctx.fill()
        ctx.globalAlpha = 1
      }
      ctx.fillStyle = isWrong ? COLORS.danger : reached ? COLORS.success : FINGER_COLORS[k]
      ctx.beginPath()
      ctx.arc(p.x, p.y, s * 0.095, 0, Math.PI * 2)
      ctx.fill()
    }

    // thumb: u — the share of the way to the target fingertip
    const goal = target ? tips[target] : THUMB_TIP
    const tip = { x: lerp(THUMB_TIP.x, goal.x, u), y: lerp(THUMB_TIP.y, goal.y, u) }
    const mid = {
      x: lerp(THUMB_BASE.x, tip.x, 0.55) - 0.1 * (1 - u),
      y: lerp(THUMB_BASE.y, tip.y, 0.5) + 0.04,
    }
    stroke([THUMB_BASE, mid, tip], s * 0.21 + 6, '#b98b66')
    stroke([THUMB_BASE, mid, tip], s * 0.21, skin)
    const tp = pt(tip)
    ctx.fillStyle = reached ? COLORS.success : COLORS.accent
    ctx.beginPath()
    ctx.arc(tp.x, tp.y, s * 0.07, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()

    if (target) {
      label(ctx, t(`fingers.${target}`), cx, cy + s * 0.8, {
        size: Math.min(28, s * 0.17),
        color: COLORS.text,
        bg: 'rgba(255,255,255,0.88)',
      })
    }
  }
}
