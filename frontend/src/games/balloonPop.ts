/**
 * "Balloons" for the exercise of an exact touch with both hands. Balloons rise on both sides of the field, the patient
 * pops them with the needles in the hands: the left ones with the left hand, the right ones with the right hand. The
 * hands may help each other. One balloon is one repetition.
 */
import { t } from '@/i18n'
import type { FailReason, PlayingHand } from '@/types/exercise'
import type { BothHands } from '@/types/landmarks'
import { clamp, COLORS, label, lerp, roundRect, type GameScene, type SceneInput } from './common'
import { drawHandOverlay } from './handOverlay'
import { segmentHit, type Point } from './slice'

export const FIELD_W = 800
export const FIELD_H = 500

/** Difficulty level within the bounds of the formulas below (the specialist may allow higher levels) */
const bounded = (level: number) => clamp(level, 1, 10)

/** Initial values to be tuned with patients, not clinical norms. Lengths in field units, L — level */
export const BALLOON_POP_CONFIG = {
  /** Working part of the frame on both axes: it is stretched to the whole field */
  workRange: { min: 0.25, max: 0.75 },
  balloonR: (L: number) => 46 - 2 * (bounded(L) - 1),
  /** The popping zone as a factor of the drawn balloon */
  hitScale: 1,
  /** Longest time between two camera frames joined into one movement, s */
  maxFrameGap: 0.3,

  /** Speed at the start of a series, units/s; the flight at level 1 takes about 8 s */
  speed0: (L: number) => 65 + 5 * (bounded(L) - 1),
  /** Balloons popped with the right hand until the next step, the factor of a step and the highest speed */
  speedEvery: 5,
  speedStep: 1.08,
  speedMax: 150,
  /** Balloons lost in a row until one step back */
  slowAfter: 3,

  /** Pause between balloons and before the first one, s */
  interval: (L: number) => 2.4 - 0.12 * (bounded(L) - 1),
  startDelay: 1,
  maxBalloons: (L: number) => 2 + Math.floor(bounded(L) / 3),
  /** Most balloons in a row from one side and the largest difference between the sides */
  maxSameSide: 3,
  maxImbalance: 2,

  /** Distance of a balloon from the outer edge and from the middle of the field */
  edgeGap: 12,
  middleGap: 4,
  /** Sway, units and rad/s */
  sway: 8,
  swayRate: 1.6,
  /** Attempts to find a place that is not above another balloon */
  launchTries: 8,

  /** Where the cactus may stand, fractions of the field (y — from the top) */
  cactusX: { min: 0.15, max: 0.85 },
  cactusY: { min: 0.15, max: 0.35 },
  /** Radius of the cactus together with its pot */
  cactusR: 36,
  /** Shortest flight to the cactus at the highest speed, s */
  cactusMinS: 1.5,
  /** Largest share of the balloons that fly into the cactus and the probability of such a flight while it is allowed */
  cactusShare: 0.25,
  cactusChance: 0.5,
  /** Distance at which the other balloons pass the cactus */
  cactusGap: 4,

  /** A shorter way of the needle to a balloon is not judged: the balloon came to the hand by itself */
  minReach: 40,
  /** Life of the scraps of a burst balloon and of the message about the help, s */
  scrapS: 0.45,
  helpMessageS: 1.5,
  /** Length of the needle and size of the hand */
  needle: 46,
  handSpan: 46,
} as const

const C = BALLOON_POP_CONFIG

export type Side = PlayingHand
const SIDES = ['left', 'right'] as const
const other = (side: Side): Side => (side === 'left' ? 'right' : 'left')

/** The colours differ in brightness too, and every balloon has a letter */
const PAINT: Record<Side, { fill: string; rim: string; letter: string }> = {
  left: { fill: '#1d4ed8', rim: '#172554', letter: '#ffffff' },
  right: { fill: '#fb923c', rim: '#9a3412', letter: '#1c1917' },
}

/** What became of one balloon */
export interface BalloonResult {
  side: Side
  /** The hand that popped it; null — none */
  hand: Side | null
  /** Popped by the hand of the other side */
  assisted: boolean
  failReason?: FailReason
  /** Only popped balloons: time since the appearance and straightness of the way of the needle */
  reachTimeS?: number
  pathEfficiency?: number | null
}

export interface BalloonPopCallbacks {
  onResult(result: BalloonResult): void
  onSpeedUp?(): void
}

/** One hand on the screen: fractions, mirrored */
export interface NeedleHand {
  tip: Point
  center: Point
  outline: Point[]
}

interface Needle extends Point {
  t: number
  /** Way since the hand appeared */
  way: number
  hand: NeedleHand
}

export interface Balloon extends Point {
  side: Side
  r: number
  /** Speed at launch: a later change does not affect balloons in the air */
  v: number
  /** x without the sway */
  cx: number
  phase: number
  /** Time since the launch, s */
  age: number
  /** Where each needle started towards this balloon; null — the hand has not been seen since */
  from: BothHands<(Point & { way: number }) | null>
}

interface Scrap extends Point {
  vx: number
  vy: number
  angle: number
  side: Side
  t: number
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

/** Position on the screen (fractions, mirrored) → field */
export function toField(pos: Point): Point {
  const { min, max } = C.workRange
  const k = (v: number) => clamp((v - min) / (max - min), 0, 1)
  return { x: k(pos.x) * FIELD_W, y: k(pos.y) * FIELD_H }
}

export class BalloonPopScene implements GameScene {
  private time = 0
  private level = 1
  private score = 0
  private active = false
  private paused = false
  /** Balloons in the series, launched ones and those with a result */
  private total = 0
  private launched = 0
  private done = 0
  private wait: number = C.startDelay
  private balloons: Balloon[] = []
  private scraps: Scrap[] = []
  private readonly sideCount: BothHands<number> = { left: 0, right: 0 }
  private lastSides: Side[] = []

  /** Speed at the start of the series and the steps above it */
  private baseSpeed: number = C.speed0(1)
  private steps = 0
  private correct = 0
  private lostInRow = 0

  private cactus: Point | null = null
  private toCactus = 0

  private needles: BothHands<Needle | null> = { left: null, right: null }
  /** Balloons popped by each hand */
  private readonly popped: BothHands<number> = { left: 0, right: 0 }
  private helpMessage = 0

  constructor(
    private readonly callbacks: BalloonPopCallbacks,
    private readonly rng: () => number = Math.random,
  ) {}

  setLevel(level: number) {
    this.level = level
  }

  setScore(score: number) {
    this.score = score
  }

  /** The game runs only during a series. @param total number of balloons in it */
  setActive(active: boolean, total = this.total) {
    if (active && !this.active) {
      this.total = total
      this.launched = 0
      this.done = 0
      this.wait = C.startDelay
      this.balloons = []
      this.scraps = []
      this.lastSides = []
      for (const side of SIDES) {
        this.sideCount[side] = 0
        this.popped[side] = 0
      }
      this.baseSpeed = C.speed0(this.level)
      this.steps = 0
      this.correct = 0
      this.lostInRow = 0
      this.cactus = this.placeCactus()
      this.toCactus = 0
      this.helpMessage = 0
      this.dropNeedles()
    }
    this.active = active
  }

  /** Speed of the next balloon, units/s */
  get speed(): number {
    return Math.min(C.speedMax, this.baseSpeed * C.speedStep ** this.steps)
  }

  private placeCactus(): Point {
    // low enough to have a balloon in the air for some time even at the highest speed
    const lowest = FIELD_H - C.speedMax * C.cactusMinS - C.cactusR - C.balloonR(1)
    return {
      x: lerp(C.cactusX.min, C.cactusX.max, this.rng()) * FIELD_W,
      y: Math.min(lowest, lerp(C.cactusY.min, C.cactusY.max, this.rng()) * FIELD_H),
    }
  }

  private dropNeedles() {
    for (const side of SIDES) this.dropNeedle(side)
  }

  private dropNeedle(side: Side) {
    this.needles[side] = null
    for (const b of this.balloons) b.from[side] = null
  }

  /**
   * Hands in a camera frame.
   * @param hands null — no hand: its next position is not joined with the previous one
   * @param tFrame time of the frame, s
   */
  setHands(hands: BothHands<NeedleHand | null> | null | undefined, tFrame: number) {
    const moves: BothHands<{ from: Point; to: Needle } | null> = { left: null, right: null }
    for (const side of SIDES) {
      const hand = hands?.[side]
      const prev = this.needles[side]
      const joined = prev !== null && tFrame - prev.t <= C.maxFrameGap
      if (!hand || !joined) this.dropNeedle(side)
      if (!hand) continue
      const at = toField(hand.tip)
      const to: Needle = { ...at, t: tFrame, hand, way: joined ? prev.way + distance(prev, at) : 0 }
      this.needles[side] = to
      for (const b of this.balloons) b.from[side] ??= { x: to.x, y: to.y, way: to.way }
      moves[side] = { from: joined ? prev : to, to }
    }
    if (!this.active || this.paused) return

    const hits = this.balloons.flatMap((balloon) => {
      // still below the field
      if (balloon.y > FIELD_H) return []
      // the own hand takes precedence when both have reached the balloon
      for (const hand of [balloon.side, other(balloon.side)]) {
        const move = moves[hand]
        const at = move && segmentHit(move.from, move.to, balloon, balloon.r * C.hitScale)
        if (move && at !== null) return [{ balloon, hand, move, at }]
      }
      return []
    })
    for (const { balloon, hand, move, at } of hits.sort((a, b) => a.at - b.at)) this.pop(balloon, hand, move, at)
  }

  /** @param at part of the movement between the two frames up to the balloon */
  private pop(b: Balloon, hand: Side, move: { from: Point; to: Needle }, at: number) {
    if (!this.active) return
    const point = {
      x: lerp(move.from.x, move.to.x, at),
      y: lerp(move.from.y, move.to.y, at),
      way: move.to.way - (1 - at) * distance(move.from, move.to),
    }
    const start = b.from[hand] ?? point
    const straight = distance(start, point)
    const pathEfficiency = straight < C.minReach ? null : Math.min(1, straight / (point.way - start.way))
    this.burst(b)
    // the way to the other balloons begins here
    for (const rest of this.balloons) rest.from[hand] = { ...point }

    const assisted = hand !== b.side
    this.popped[hand]++
    this.lostInRow = 0
    if (assisted) this.helpMessage = C.helpMessageS
    this.finish({ side: b.side, hand, assisted, reachTimeS: b.age, pathEfficiency })
    if (!assisted && ++this.correct % C.speedEvery === 0) this.speedUp()
  }

  private lose(b: Balloon, failReason: FailReason) {
    if (++this.lostInRow >= C.slowAfter) {
      this.lostInRow = 0
      this.steps = Math.max(0, this.steps - 1)
    }
    this.finish({ side: b.side, hand: null, assisted: false, failReason })
  }

  private finish(result: BalloonResult) {
    if (++this.done >= this.total) this.active = false
    this.callbacks.onResult(result)
  }

  private speedUp() {
    if (this.speed >= C.speedMax) return
    this.steps++
    if (this.active) this.callbacks.onSpeedUp?.()
  }

  private burst(b: Balloon) {
    this.balloons = this.balloons.filter((o) => o !== b)
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4 + b.phase
      const [dx, dy] = [Math.cos(angle), Math.sin(angle)]
      this.scraps.push({ x: b.x + dx * b.r * 0.6, y: b.y + dy * b.r * 0.6, vx: dx * 110, vy: dy * 110, angle, side: b.side, t: 0 })
    }
  }

  update(dt: number, input: SceneInput) {
    this.paused = input.state === 'Paused'
    // the last balloon bursts to the end after the series
    if (!this.paused) this.moveScraps(dt)
    if (!this.active) return
    if (this.paused) {
      // everything stays where it is until a hand is back
      this.dropNeedles()
      return
    }
    this.time += dt
    this.helpMessage = Math.max(0, this.helpMessage - dt)

    for (const b of this.balloons) {
      b.age += dt
      b.y -= b.v * dt
      b.x = b.cx + C.sway * Math.sin(C.swayRate * b.age + b.phase)
    }
    for (const b of [...this.balloons]) {
      if (this.cactus && distance(b, this.cactus) <= b.r + C.cactusR) {
        this.burst(b)
        this.lose(b, 'cactus')
      } else if (b.y + b.r < 0) {
        this.balloons = this.balloons.filter((o) => o !== b)
        this.lose(b, 'missed')
      }
    }

    this.wait -= dt
    if (this.active && this.wait <= 0 && this.launched < this.total && this.balloons.length < C.maxBalloons(this.level)) {
      this.launch()
    }
  }

  private moveScraps(dt: number) {
    for (const s of this.scraps) {
      s.t += dt
      s.x += s.vx * dt
      s.y += s.vy * dt
      s.vy += 260 * dt
    }
    this.scraps = this.scraps.filter((s) => s.t < C.scrapS)
  }

  private launch() {
    const side = this.nextSide()
    const r = C.balloonR(this.level)
    const cx = this.place(side, r)
    const phase = this.rng() * Math.PI * 2
    const start = (needle: Needle | null) => needle && { x: needle.x, y: needle.y, way: needle.way }
    this.balloons.push({
      side,
      r,
      v: this.speed,
      cx,
      x: cx + C.sway * Math.sin(phase),
      // just below the field
      y: FIELD_H + r,
      phase,
      age: 0,
      from: { left: start(this.needles.left), right: start(this.needles.right) },
    })
    this.launched++
    this.sideCount[side]++
    this.lastSides = [...this.lastSides, side].slice(-C.maxSameSide)
    this.wait = C.interval(this.level)
  }

  /** Random, but both sides get about the same number of balloons */
  private nextSide(): Side {
    const side: Side = this.rng() < 0.5 ? 'left' : 'right'
    const run = this.lastSides.length === C.maxSameSide && this.lastSides.every((s) => s === side)
    const ahead = this.sideCount[side] - this.sideCount[other(side)] >= C.maxImbalance
    return run || ahead ? other(side) : side
  }

  /** Where a balloon rises: on its own half, past the cactus or, not too often, into it */
  private place(side: Side, r: number): number {
    const outer = C.edgeGap + r + C.sway
    const inner = FIELD_W / 2 - C.middleGap - r - C.sway
    const [lo, hi] = side === 'left' ? [outer, inner] : [FIELD_W - inner, FIELD_W - outer]
    let lanes: [number, number][] = [[lo, hi]]
    if (this.cactus) {
      const { x } = this.cactus
      const near = (r + C.cactusR) / 2
      const into: [number, number] = [Math.max(lo, x - near), Math.min(hi, x + near)]
      const allowed = into[0] <= into[1] && this.toCactus + 1 <= C.cactusShare * (this.launched + 1)
      if (allowed && this.rng() < C.cactusChance) {
        this.toCactus++
        lanes = [into]
      } else {
        const past = r + C.cactusR + C.sway + C.cactusGap
        const free = ([[lo, Math.min(hi, x - past)], [Math.max(lo, x + past), hi]] as [number, number][]).filter(([a, b]) => a <= b)
        if (free.length > 0) lanes = free
      }
    }
    const pick = () => {
      let k = this.rng() * lanes.reduce((sum, [a, b]) => sum + b - a, 0)
      for (const [a, b] of lanes) {
        if (k <= b - a) return a + k
        k -= b - a
      }
      return lanes[lanes.length - 1][1]
    }
    let cx = pick()
    const crowded = () => this.balloons.some((b) => b.side === side && Math.abs(b.cx - cx) < b.r + r)
    for (let i = 1; i < C.launchTries && crowded(); i++) cx = pick()
    return cx
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number) {
    ctx.fillStyle = '#cbd5e1'
    ctx.fillRect(0, 0, w, h)
    const k = Math.min(w / FIELD_W, h / FIELD_H)
    ctx.save()
    ctx.translate((w - FIELD_W * k) / 2, (h - FIELD_H * k) / 2)
    ctx.scale(k, k)
    ctx.beginPath()
    ctx.rect(0, 0, FIELD_W, FIELD_H)
    ctx.clip()
    const sky = ctx.createLinearGradient(0, 0, 0, FIELD_H)
    sky.addColorStop(0, '#e0f2fe')
    sky.addColorStop(1, '#f8fafc')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, FIELD_W, FIELD_H)
    // the sides of the hands
    ctx.strokeStyle = '#94a3b8'
    ctx.lineWidth = 2
    ctx.setLineDash([10, 12])
    ctx.beginPath()
    ctx.moveTo(FIELD_W / 2, 50)
    ctx.lineTo(FIELD_W / 2, FIELD_H)
    ctx.stroke()
    ctx.setLineDash([])

    if (this.cactus) drawCactus(ctx, this.cactus)
    for (const b of this.balloons) drawBalloon(ctx, b)
    for (const s of this.scraps) {
      ctx.save()
      ctx.globalAlpha = 1 - s.t / C.scrapS
      ctx.translate(s.x, s.y)
      ctx.rotate(s.angle + 5 * s.t)
      ctx.fillStyle = PAINT[s.side].fill
      ctx.beginPath()
      ctx.moveTo(-9, -5)
      ctx.quadraticCurveTo(0, -9, 9, -3)
      ctx.lineTo(2, 7)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    }
    for (const side of SIDES) {
      const needle = this.needles[side]
      if (needle) drawNeedle(ctx, needle, side)
    }

    const bg = 'rgba(255,255,255,0.9)'
    label(ctx, t('games.balloonPop.left', { n: this.popped.left }), 16, 24, { size: 22, color: PAINT.left.fill, align: 'left', bg })
    label(ctx, t('games.balloonPop.score', { n: this.score }), FIELD_W / 2, 24, { size: 22, bg })
    label(ctx, t('games.balloonPop.right', { n: this.popped.right }), FIELD_W - 16, 24, { size: 22, color: PAINT.right.rim, align: 'right', bg })
    if (this.helpMessage > 0) {
      label(ctx, t('games.balloonPop.helped'), FIELD_W / 2, FIELD_H - 36, { size: 26, color: COLORS.success, bg })
    }
    ctx.restore()
  }
}

function drawBalloon(ctx: CanvasRenderingContext2D, b: Balloon) {
  const { fill, rim, letter } = PAINT[b.side]
  ctx.save()
  ctx.translate(b.x, b.y)
  // the string sways behind the balloon
  const bend = 6 * Math.sin(C.swayRate * b.age + b.phase - 1)
  ctx.strokeStyle = '#475569'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(0, b.r + 6)
  ctx.quadraticCurveTo(bend, b.r + 22, -bend, b.r + 40)
  ctx.stroke()
  ctx.fillStyle = rim
  ctx.beginPath()
  ctx.moveTo(0, b.r - 3)
  ctx.lineTo(-7, b.r + 8)
  ctx.lineTo(7, b.r + 8)
  ctx.fill()
  // the outline lies inside the radius: the popping zone is what is drawn
  ctx.fillStyle = fill
  ctx.strokeStyle = rim
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(0, 0, b.r - 1.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = 'rgba(255,255,255,0.5)'
  ctx.beginPath()
  ctx.ellipse(-b.r * 0.45, -b.r * 0.5, b.r * 0.2, b.r * 0.12, -0.7, 0, Math.PI * 2)
  ctx.fill()
  label(ctx, t(`games.balloonPop.letter.${b.side}`), 0, 2, { size: Math.round(b.r * 1.05), color: letter })
  ctx.restore()
}

/** The hand with its needle; the drawn hand is shifted so that its index fingertip is the tip of the needle */
function drawNeedle(ctx: CanvasRenderingContext2D, needle: Needle, side: Side) {
  const { tip, center, outline } = needle.hand
  const size = outline.length > 9 ? distance(outline[0], outline[9]) : 0
  const s = C.handSpan / (size || 0.1)
  const [dx, dy] = [(tip.x - center.x) * s, (tip.y - center.y) * s]
  drawHandOverlay(ctx, outline, needle.x - dx, needle.y - dy, C.handSpan)

  // from the hand to the tip; the finger of a closed hand has no clear direction, then the needle points up
  const len = Math.hypot(dx, dy)
  const [ux, uy] = len > C.handSpan * 0.25 ? [dx / len, dy / len] : [0, -1]
  const [bx, by] = [needle.x - ux * C.needle, needle.y - uy * C.needle]
  ctx.save()
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(needle.x, needle.y)
  ctx.lineTo(bx - uy * 5, by + ux * 5)
  ctx.lineTo(bx + uy * 5, by - ux * 5)
  ctx.closePath()
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 5
  ctx.stroke()
  ctx.fillStyle = PAINT[side].fill
  ctx.fill()
  ctx.strokeStyle = PAINT[side].rim
  ctx.lineWidth = 1.5
  ctx.stroke()
  ctx.restore()
}

/** A cactus in a pot on a small shelf, within a circle of radius cactusR */
function drawCactus(ctx: CanvasRenderingContext2D, at: Point) {
  const R = C.cactusR
  ctx.save()
  ctx.translate(at.x, at.y)
  ctx.lineCap = 'round'
  // stem and two arms
  for (const [color, extra] of [['#14532d', 4], ['#22a04b', 0]] as const) {
    ctx.strokeStyle = color
    ctx.lineWidth = R * 0.5 + extra
    ctx.beginPath()
    ctx.moveTo(0, R * 0.2)
    ctx.lineTo(0, -R * 0.68)
    ctx.stroke()
    ctx.lineWidth = R * 0.24 + extra
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.quadraticCurveTo(-R * 0.62, 0, -R * 0.6, -R * 0.4)
    ctx.moveTo(0, -R * 0.12)
    ctx.quadraticCurveTo(R * 0.62, -R * 0.12, R * 0.6, -R * 0.52)
    ctx.stroke()
  }
  ctx.strokeStyle = '#f0fdf4'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  for (const [x, y] of [[-0.1, -0.7], [0.1, -0.5], [-0.1, -0.3], [0.1, -0.1], [-0.6, -0.3], [0.6, -0.42]]) {
    ctx.moveTo(x * R - 3, y * R - 3)
    ctx.lineTo(x * R + 3, y * R + 3)
    ctx.moveTo(x * R + 3, y * R - 3)
    ctx.lineTo(x * R - 3, y * R + 3)
  }
  ctx.stroke()
  // pot
  ctx.fillStyle = '#b45309'
  ctx.beginPath()
  ctx.moveTo(-R * 0.45, R * 0.25)
  ctx.lineTo(R * 0.45, R * 0.25)
  ctx.lineTo(R * 0.32, R * 0.82)
  ctx.lineTo(-R * 0.32, R * 0.82)
  ctx.fill()
  ctx.fillStyle = '#92400e'
  roundRect(ctx, -R * 0.52, R * 0.18, R * 1.04, R * 0.18, 3)
  ctx.fill()
  // shelf
  ctx.fillStyle = '#57534e'
  roundRect(ctx, -R * 0.62, R * 0.82, R * 1.24, R * 0.16, 2)
  ctx.fill()
  ctx.restore()
}
