/**
 * "Fruit and Sabre" for the exercise of wide hand movements in all directions. Fruits fly up from below, the patient
 * cuts them with fast movements of the hand and holds back from a bomb. One fruit is one repetition.
 * When the patient does not keep up, a helper opens parachutes over the falling fruits.
 */
import { t } from '@/i18n'
import { clamp, COLORS, label, lerp, type GameScene, type SceneInput } from './common'
import { drawBomb, drawChute, drawFruit, drawHalf, FRUIT_KINDS, type FruitKind, type Sprites } from './fruitArt'
import { segmentHit, speed, type Point } from './slice'

export const FIELD_W = 800
export const FIELD_H = 500

/** Difficulty level within the bounds of the formulas below (the specialist may allow higher levels) */
const bounded = (level: number) => clamp(level, 1, 10)

/** Initial values to be tuned with patients, not clinical norms. Lengths in field units, L — level */
export const FRUITS_CONFIG = {
  /** Working part of the frame on both axes: it is stretched to the whole field */
  workRange: { min: 0.25, max: 0.75 },
  /** Smallest speed of a cut, units/s */
  cutSpeed: 250,
  /** Longest time between two camera frames joined into one movement, s */
  maxFrameGap: 0.3,
  /** Life of the sabre trail, s */
  trailS: 0.25,

  /** Acceleration of falling, units/s²; the flight at level 1 takes about 4 s */
  gravity: (L: number) => 180 + 13 * (bounded(L) - 1),
  fruitR: 38,
  /** Factors of the collision zones */
  fruitHit: 1.3,
  bombHit: 0.8,
  /** Highest point of the flight, fractions of the field height */
  peak: { min: 0.6, max: 0.85 },
  /** Distance of the flight from the side edges and its largest horizontal length */
  sideMargin: 65,
  maxDrift: 260,

  /** Pause between launches and before the first one, s */
  interval: (L: number) => 2.2 - 0.14 * (bounded(L) - 1),
  startDelay: 1,
  maxFruits: (L: number) => 1 + Math.floor(bounded(L) / 3),

  /** Probability of a bomb instead of a fruit */
  bombChance: (L: number) => 0.08 + 0.012 * (bounded(L) - 1),
  /** Fruits before the first bomb */
  bombFree: 5,
  /** Smallest distance between a bomb and a fruit when one of them is launched, and during the flight */
  bombGap: 150,
  bombClear: 110,
  /** Attempts to find a safe flight at a time */
  launchTries: 12,

  /** The helper: switched on by helpMisses missed fruits of the last helpWindow, off by helpStreak cuts in a row */
  helpWindow: 6,
  helpMisses: 3,
  helpStreak: 5,
  helpMaxFruits: 2,
  helpInterval: 3,
  /** Falling under a parachute, units/s; time to open it, s; sway, units and rad/s */
  chuteSpeed: 60,
  chuteOpenS: 0.3,
  sway: 10,
  swayRate: 1.8,
  /** Time the message about the helper is shown, s */
  helpMessageS: 4,

  /** A bomb cannot be cut for this long after a pause, s */
  resumeSafeS: 1,
  /** Life of the halves of a cut fruit, s */
  halfS: 0.9,
} as const

const C = FRUITS_CONFIG
const R = C.fruitR

export interface FruitsCallbacks {
  /**
   * Fruits cut between two camera frames.
   * @param assisted for each fruit: it was falling under a parachute
   * @param combo the same movement has cut more than one fruit
   */
  onCut(assisted: boolean[], combo: boolean): void
  /** An uncut fruit fell below the field */
  onMiss(): void
  /** A bomb was cut: the end of the series */
  onBomb(): void
  onBombLaunch?(): void
  /** The helper was switched on or off */
  onHelp?(on: boolean): void
}

/** Position of the hand on the screen (fractions, mirrored) → field */
export function toField(pos: Point): Point {
  const { min, max } = C.workRange
  const k = (v: number) => clamp((v - min) / (max - min), 0, 1)
  return { x: k(pos.x) * FIELD_W, y: k(pos.y) * FIELD_H }
}

export interface Flying extends Point {
  kind: FruitKind | 'bomb'
  /** x without the sway */
  cx: number
  vx: number
  vy: number
  /** Acceleration at launch: a level change does not affect objects in the air */
  g: number
  angle: number
  spin: number
  /** Time since the parachute started to open and the vertical speed at that moment */
  chute: { t: number; v0: number } | null
}

const smooth = (k: number) => k * k * (3 - 2 * k)
const chuteOpen = (b: Flying) => (b.chute ? smooth(clamp(b.chute.t / C.chuteOpenS, 0, 1)) : 0)

/** Moves an object by dt */
export function advance(b: Flying, dt: number): void {
  if (b.chute) {
    b.chute.t += dt
    const k = chuteOpen(b)
    b.vy = lerp(b.chute.v0, C.chuteSpeed, k)
    b.y += b.vy * dt
    // the drift dies away, so that a long fall does not leave the field
    b.cx += b.vx * (1 - k) * dt
    b.x = b.cx + k * C.sway * Math.sin(C.swayRate * b.chute.t)
    b.angle += b.spin * (1 - k) * dt
    return
  }
  b.y += b.vy * dt + (b.g * dt * dt) / 2
  b.vy += b.g * dt
  b.cx += b.vx * dt
  b.x = b.cx
  b.angle += b.spin * dt
}

const gone = (b: Flying) => b.vy > 0 && b.y - R > FIELD_H
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const copy = (b: Flying): Flying => ({ ...b, chute: b.chute && { ...b.chute } })

/** The two objects keep the distance until one of them leaves the field */
function keepApart(a: Flying, b: Flying): boolean {
  const p = copy(a)
  const q = copy(b)
  while (!gone(p) && !gone(q)) {
    if (distance(p, q) < C.bombClear) return false
    advance(p, 0.05)
    advance(q, 0.05)
  }
  return true
}

interface Half extends Point {
  kind: FruitKind
  vx: number
  vy: number
  /** Direction of the cut and the rotation of the fruit relative to it */
  cut: number
  tilt: number
  side: 1 | -1
  t: number
}

export class FruitsScene implements GameScene {
  private time = 0
  private level = 1
  private active = false
  private paused = false
  /** Fruits in the series and how many of them have been launched */
  private total = 0
  private launched = 0
  /** Fruits with a result: cut or fallen */
  private done = 0
  private wait: number = C.startDelay
  private objects: Flying[] = []
  private halves: Half[] = []

  private help = false
  /** Results since the last change of the mode: true — cut */
  private results: boolean[] = []
  private helpMessage = 0

  /** Hand in the previous camera frame; null — there was none */
  private blade: (Point & { t: number }) | null = null
  private trail: (Point & { t: number })[] = []
  /** Fruits cut since the hand last slowed down */
  private swingCuts = 0
  /** Time left during which a bomb cannot be cut */
  private bombSafe = 0
  private sprites: Sprites = {}

  constructor(
    private readonly callbacks: FruitsCallbacks,
    private readonly rng: () => number = Math.random,
  ) {}

  setLevel(level: number) {
    this.level = level
  }

  setSprites(sprites: Sprites) {
    this.sprites = sprites
  }

  /** The game runs only during a series. @param total number of fruits in it */
  setActive(active: boolean, total = this.total) {
    if (active && !this.active) {
      this.total = total
      this.launched = 0
      this.done = 0
      this.wait = C.startDelay
      this.objects = []
      this.halves = []
      this.help = false
      this.results = []
      this.helpMessage = 0
      this.bombSafe = 0
      this.dropBlade()
    }
    this.active = active
  }

  private dropBlade() {
    this.blade = null
    this.swingCuts = 0
  }

  /**
   * Hand in a camera frame.
   * @param pos palm centre on the screen; null — no hand: the next position is not joined with the previous one
   * @param tFrame time of the frame, s
   */
  setHand(pos: Point | null, tFrame: number) {
    if (!pos) {
      this.dropBlade()
      return
    }
    const from = this.blade
    const to = { ...toField(pos), t: tFrame }
    this.blade = to
    if (!from || to.t - from.t > C.maxFrameGap) {
      this.trail = []
      this.swingCuts = 0
    }
    this.trail.push({ x: to.x, y: to.y, t: this.time })
    if (!from || !this.active || this.paused || to.t - from.t > C.maxFrameGap) return
    if (speed(from, to, to.t - from.t) < C.cutSpeed) {
      this.swingCuts = 0
      return
    }
    this.cut(from, to)
  }

  private cut(from: Point, to: Point) {
    const hits = this.objects
      .flatMap((object) => {
        const bomb = object.kind === 'bomb'
        if (bomb && this.bombSafe > 0) return []
        const at = segmentHit(from, to, object, R * (bomb ? C.bombHit : C.fruitHit))
        return at === null ? [] : [{ object, at }]
      })
      .sort((a, b) => a.at - b.at)
    // whatever lies behind the bomb is not cut any more
    const bombAt = hits.findIndex((h) => h.object.kind === 'bomb')
    const fruits = (bombAt < 0 ? hits : hits.slice(0, bombAt)).map((h) => h.object)

    if (fruits.length > 0) {
      this.objects = this.objects.filter((o) => !fruits.includes(o))
      const angle = Math.atan2(to.y - from.y, to.x - from.x)
      for (const f of fruits) this.split(f, angle)
      this.swingCuts += fruits.length
      this.callbacks.onCut(fruits.map((f) => f.chute !== null), this.swingCuts > 1)
      for (let i = 0; i < fruits.length; i++) this.record(true)
    }
    // with the last fruit the series is over, the bomb behind it no longer matters
    if (bombAt >= 0 && this.active) {
      this.active = false
      this.callbacks.onBomb()
    }
  }

  private split(f: Flying, cut: number) {
    for (const side of [-1, 1] as const) {
      this.halves.push({
        kind: f.kind as FruitKind,
        x: f.x,
        y: f.y,
        // apart, across the cut
        vx: f.vx - Math.sin(cut) * 90 * side,
        vy: Math.min(f.vy, 0) * 0.5 + Math.cos(cut) * 90 * side,
        cut,
        tilt: f.angle - cut,
        side,
        t: 0,
      })
    }
  }

  /** Result of a fruit: the helper is switched on and off by the results since the last change */
  private record(success: boolean) {
    if (++this.done >= this.total) {
      this.active = false
      return
    }
    this.results.push(success)
    const misses = this.results.slice(-C.helpWindow).filter((ok) => !ok).length
    const last = this.results.slice(-C.helpStreak)
    const change = this.help ? last.length === C.helpStreak && last.every(Boolean) : misses >= C.helpMisses
    if (!change) return
    this.help = !this.help
    this.results = []
    this.helpMessage = this.help ? C.helpMessageS : 0
    this.callbacks.onHelp?.(this.help)
  }

  update(dt: number, input: SceneInput) {
    this.paused = input.state === 'Paused'
    if (!this.active) return
    if (this.paused) {
      // everything stays where it is until the hand is back
      this.bombSafe = C.resumeSafeS
      this.dropBlade()
      return
    }
    this.time += dt
    this.trail = this.trail.filter((p) => this.time - p.t < C.trailS)
    this.bombSafe = Math.max(0, this.bombSafe - dt)
    this.helpMessage = Math.max(0, this.helpMessage - dt)

    for (const h of this.halves) {
      h.t += dt
      h.x += h.vx * dt
      h.y += h.vy * dt
      h.vy += C.gravity(this.level) * dt
    }
    this.halves = this.halves.filter((h) => h.t < C.halfS)

    for (const o of this.objects) {
      if (this.help && !o.chute && o.kind !== 'bomb' && o.vy >= 0) this.openChute(o)
      advance(o, dt)
    }
    const fallen = this.objects.filter(gone)
    this.objects = this.objects.filter((o) => !fallen.includes(o))
    for (const o of fallen) {
      // a bomb that fell is what was asked for
      if (o.kind === 'bomb') continue
      this.callbacks.onMiss()
      this.record(false)
    }

    this.wait -= dt
    if (this.wait <= 0) this.launchNext()
  }

  /** The slow fall must not cross the way of a bomb already in the air: then the parachute opens a little later */
  private openChute(o: Flying) {
    const next = copy(o)
    next.chute = { t: 0, v0: o.vy }
    if (this.objects.every((b) => b.kind !== 'bomb' || keepApart(next, b))) o.chute = next.chute
  }

  private launchNext() {
    const inAir = this.objects.filter((o) => o.kind !== 'bomb').length
    const most = this.help ? Math.min(C.helpMaxFruits, C.maxFruits(this.level)) : C.maxFruits(this.level)
    if (this.launched >= this.total || inAir >= most) return

    const bombAllowed = !this.help && this.launched >= C.bombFree && !this.objects.some((o) => o.kind === 'bomb')
    const bomb = bombAllowed && this.rng() < C.bombChance(this.level) ? this.findFlight('bomb') : null
    const kind = FRUIT_KINDS[Math.min(FRUIT_KINDS.length - 1, Math.floor(this.rng() * FRUIT_KINDS.length))]
    const next = bomb ?? this.findFlight(kind)
    // no safe way past the bomb now — another try in the next frame
    if (!next) return
    this.objects.push(next)
    this.wait = this.help ? C.helpInterval : C.interval(this.level)
    if (bomb) this.callbacks.onBombLaunch?.()
    else this.launched++
  }

  /** Random flight on which a bomb and the fruits never come close; null — not found */
  private findFlight(kind: Flying['kind']): Flying | null {
    const others = this.objects.filter((o) => (o.kind === 'bomb') !== (kind === 'bomb'))
    for (let i = 0; i < C.launchTries; i++) {
      const next = this.flight(kind)
      if (others.every((o) => distance(o, next) >= C.bombGap && keepApart(o, next))) return next
    }
    return null
  }

  private flight(kind: Flying['kind']): Flying {
    const g = C.gravity(this.level)
    const span = FIELD_W - 2 * C.sideMargin
    const x = C.sideMargin + this.rng() * span
    const end = clamp(x + (2 * this.rng() - 1) * C.maxDrift, C.sideMargin, FIELD_W - C.sideMargin)
    // from just below the field
    const vy = -Math.sqrt(2 * g * (R + lerp(C.peak.min, C.peak.max, this.rng()) * FIELD_H))
    return {
      kind,
      x,
      cx: x,
      y: FIELD_H + R,
      vx: (end - x) / ((-2 * vy) / g),
      vy,
      g,
      angle: 0,
      // the fuse of a bomb stays on top
      spin: kind === 'bomb' ? 0 : (2 * this.rng() - 1) * 1.5,
      chute: null,
    }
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
    // light, so that the dark bomb stands out
    const sky = ctx.createLinearGradient(0, 0, 0, FIELD_H)
    sky.addColorStop(0, '#dbeafe')
    sky.addColorStop(1, '#f8fafc')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, FIELD_W, FIELD_H)

    for (const half of this.halves) {
      ctx.save()
      ctx.globalAlpha = 1 - half.t / C.halfS
      ctx.translate(half.x, half.y)
      ctx.rotate(half.cut + half.side * half.t)
      drawHalf(ctx, half.kind, R, half.tilt, half.side, this.sprites)
      ctx.restore()
    }
    for (const o of this.objects) {
      ctx.save()
      ctx.translate(o.x, o.y)
      if (o.chute) drawChute(ctx, R, chuteOpen(o))
      ctx.rotate(o.angle)
      if (o.kind === 'bomb') drawBomb(ctx, R, this.time, this.sprites)
      else drawFruit(ctx, o.kind, R, this.sprites)
      ctx.restore()
    }
    this.drawBlade(ctx)
    if (this.helpMessage > 0) {
      label(ctx, t('games.fruits.helper'), FIELD_W / 2, FIELD_H - 36, { size: 24, color: COLORS.text, bg: 'rgba(255,255,255,0.9)' })
    }
    ctx.restore()
  }

  private drawBlade(ctx: CanvasRenderingContext2D) {
    if (!this.blade) return
    ctx.lineCap = 'round'
    // the newer, the wider
    for (let i = 1; i < this.trail.length; i++) {
      const a = this.trail[i - 1]
      const b = this.trail[i]
      const fresh = clamp(1 - (this.time - b.t) / C.trailS, 0, 1)
      for (const [color, width] of [['#1e3a8a', 14], ['#e0f2fe', 7]] as const) {
        ctx.strokeStyle = color
        ctx.lineWidth = Math.max(1, width * fresh)
        ctx.beginPath()
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(b.x, b.y)
        ctx.stroke()
      }
    }
    ctx.fillStyle = '#e0f2fe'
    ctx.strokeStyle = '#1e3a8a'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.arc(this.blade.x, this.blade.y, 11, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
}
