/**
 * Shared helpers of game scenes (Canvas 2D, without Vue).
 * Scenes receive only u, the state machine state and engine feedback — no landmarks.
 */

import { t } from '@/i18n'

/** Scene message: translated on every render, so it follows the language */
export type Msg = () => string

export function msg(key: string, params: Record<string, unknown> = {}): Msg {
  return () => t(key, params)
}

/** Exercise state machine state (duplicated here so that scenes do not depend on model modules) */
export type ExerciseState = 'Waiting' | 'Moving' | 'Holding' | 'Returning' | 'Paused'

/** Scene input for every rendered frame */
export interface SceneInput {
  /** Interpolated value of u (0..1) */
  u: number
  state: ExerciseState
  /** Goal and starting-position thresholds (fractions of the range) */
  thetaG: number
  thetaR: number
  /** Palm centre in screen coordinates 0..1 (mirrored); null — no hand */
  handPos: { x: number; y: number } | null
}

/** Common scene interface */
export interface GameScene {
  update(dt: number, input: SceneInput): void
  draw(ctx: CanvasRenderingContext2D, width: number, height: number, input: SceneInput): void
}

/**
 * Exponential smoothing of a value between camera frames so that the render rate
 * does not depend on the frame processing rate.
 */
export class Smoothed {
  constructor(
    public value = 0,
    /** Time constant, s */
    private readonly tau = 0.08,
  ) {}

  step(target: number, dt: number): number {
    const k = 1 - Math.exp(-Math.max(0, dt) / this.tau)
    this.value += (target - this.value) * k
    return this.value
  }

  reset(v: number): void {
    this.value = v
  }
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k

/** Scene colours (text contrast per WCAG AA on a light background) */
export const COLORS = {
  text: '#0f172a',
  muted: '#334155',
  accent: '#1d4ed8',
  success: '#15803d',
  danger: '#b91c1c',
  warning: '#b45309',
  highlight: '#f59e0b',
}

/** Text with a semi-transparent backing for readability over the scene */
export function label(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  opts: { size?: number; color?: string; align?: CanvasTextAlign; bg?: string } = {},
) {
  const size = opts.size ?? 24
  ctx.save()
  ctx.font = `600 ${size}px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`
  ctx.textAlign = opts.align ?? 'center'
  ctx.textBaseline = 'middle'
  if (opts.bg) {
    const w = ctx.measureText(text).width + size
    const x0 = ctx.textAlign === 'center' ? x - w / 2 : ctx.textAlign === 'right' ? x - w + size / 2 : x - size / 2
    ctx.fillStyle = opts.bg
    roundRect(ctx, x0, y - size * 0.8, w, size * 1.6, size * 0.4)
    ctx.fill()
  }
  ctx.fillStyle = opts.color ?? COLORS.text
  ctx.fillText(text, x, y)
  ctx.restore()
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

/** Movement completion indicator: a bar with θ_r and θ_g marks */
export function drawProgressBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  input: Pick<SceneInput, 'u' | 'thetaG' | 'thetaR' | 'state'>,
) {
  ctx.save()
  ctx.fillStyle = 'rgba(15, 23, 42, 0.12)'
  roundRect(ctx, x, y, w, h, h / 2)
  ctx.fill()
  const reached = input.state === 'Holding' || input.state === 'Returning'
  ctx.fillStyle = reached ? COLORS.success : COLORS.accent
  roundRect(ctx, x, y, Math.max(h, w * clamp(input.u, 0, 1)), h, h / 2)
  ctx.fill()
  ctx.strokeStyle = COLORS.text
  ctx.lineWidth = 3
  const gx = x + w * input.thetaG
  ctx.beginPath()
  ctx.moveTo(gx, y - 6)
  ctx.lineTo(gx, y + h + 6)
  ctx.stroke()
  ctx.restore()
}
