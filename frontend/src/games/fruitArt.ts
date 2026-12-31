/**
 * Pictures of the "Fruit and Sabre" game, drawn on the canvas around the origin.
 * Own images can be used instead: put their URLs into FRUIT_IMAGES, everything without an image is drawn as before.
 */
import { roundRect } from './common'

export const FRUIT_KINDS = ['apple', 'orange', 'watermelon', 'lemon', 'plum'] as const
export type FruitKind = (typeof FRUIT_KINDS)[number]
export type ObjectKind = FruitKind | 'bomb'
export type Sprites = Partial<Record<ObjectKind, CanvasImageSource>>

/** Square pictures with a transparent background, e.g. { apple: '/images/fruits/apple.png' } */
export const FRUIT_IMAGES: Partial<Record<ObjectKind, string>> = {}

/** Loads the images; one that fails to load is left out */
export async function loadSprites(urls: Partial<Record<ObjectKind, string>>): Promise<Sprites> {
  const out: Sprites = {}
  await Promise.all(
    (Object.entries(urls) as [ObjectKind, string][]).map(async ([kind, url]) => {
      const img = new Image()
      img.src = url
      try {
        await img.decode()
        out[kind] = img
      } catch (err) {
        console.warn(`Image of "${kind}" is unavailable`, err)
      }
    }),
  )
  return out
}

/** Flesh on the cut */
const FLESH: Record<FruitKind, string> = {
  apple: '#fef3c7',
  orange: '#fdba74',
  watermelon: '#f43f5e',
  lemon: '#fef9c3',
  plum: '#fbbf24',
}

type Ctx = CanvasRenderingContext2D

function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, color: string, rotation = 0) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2)
  ctx.fill()
}

function stem(ctx: Ctx, r: number, y: number) {
  ctx.strokeStyle = '#713f12'
  ctx.lineWidth = r * 0.12
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(0, y)
  ctx.quadraticCurveTo(0, y - r * 0.25, r * 0.12, y - r * 0.4)
  ctx.stroke()
}

const FRUITS: Record<FruitKind, (ctx: Ctx, r: number) => void> = {
  // two lobes with a dip at the top, a stem and a leaf
  apple(ctx, r) {
    ctx.fillStyle = '#dc2626'
    ctx.beginPath()
    ctx.moveTo(0, -r * 0.6)
    ctx.bezierCurveTo(r * 0.5, -r * 1.15, r * 1.25, -r * 0.6, r * 0.95, r * 0.2)
    ctx.bezierCurveTo(r * 0.75, r * 0.95, r * 0.3, r * 1.1, 0, r * 0.85)
    ctx.bezierCurveTo(-r * 0.3, r * 1.1, -r * 0.75, r * 0.95, -r * 0.95, r * 0.2)
    ctx.bezierCurveTo(-r * 1.25, -r * 0.6, -r * 0.5, -r * 1.15, 0, -r * 0.6)
    ctx.fill()
    ellipse(ctx, -r * 0.5, -r * 0.3, r * 0.14, r * 0.26, 'rgba(255,255,255,0.55)', 0.4)
    stem(ctx, r, -r * 0.6)
    ellipse(ctx, r * 0.4, -r * 0.95, r * 0.32, r * 0.14, '#16a34a', -0.4)
  },
  // a round fruit with a dotted peel
  orange(ctx, r) {
    ellipse(ctx, 0, 0, r, r, '#f97316')
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4
      const d = r * 0.27 * Math.sqrt(i + 1)
      ellipse(ctx, Math.cos(a) * d, Math.sin(a) * d, r * 0.05, r * 0.05, '#c2410c')
    }
    ellipse(ctx, 0, -r * 0.88, r * 0.16, r * 0.1, '#15803d')
  },
  // a wide striped oval
  watermelon(ctx, r) {
    ellipse(ctx, 0, 0, r * 1.25, r * 0.95, '#22c55e')
    ctx.strokeStyle = '#14532d'
    ctx.lineWidth = r * 0.13
    for (const k of [-0.75, -0.3, 0.3, 0.75]) {
      ctx.beginPath()
      ctx.ellipse(0, 0, r * 1.2 * Math.abs(k), r * 0.92, 0, k > 0 ? -Math.PI / 2 : Math.PI / 2, k > 0 ? Math.PI / 2 : Math.PI * 1.5)
      ctx.stroke()
    }
  },
  // pointed at both ends
  lemon(ctx, r) {
    ctx.fillStyle = '#facc15'
    ctx.strokeStyle = '#a16207'
    ctx.lineWidth = r * 0.06
    ctx.beginPath()
    ctx.moveTo(-r * 1.25, 0)
    ctx.bezierCurveTo(-r * 0.9, -r * 0.2, -r * 0.8, -r * 0.8, 0, -r * 0.8)
    ctx.bezierCurveTo(r * 0.8, -r * 0.8, r * 0.9, -r * 0.2, r * 1.25, 0)
    ctx.bezierCurveTo(r * 0.9, r * 0.2, r * 0.8, r * 0.8, 0, r * 0.8)
    ctx.bezierCurveTo(-r * 0.8, r * 0.8, -r * 0.9, r * 0.2, -r * 1.25, 0)
    ctx.fill()
    ctx.stroke()
    ellipse(ctx, -r * 0.35, -r * 0.35, r * 0.28, r * 0.12, 'rgba(255,255,255,0.65)', -0.4)
  },
  // a tall oval with a groove
  plum(ctx, r) {
    ellipse(ctx, 0, r * 0.05, r * 0.78, r, '#7e22ce')
    ctx.strokeStyle = '#4c1d95'
    ctx.lineWidth = r * 0.09
    ctx.beginPath()
    ctx.moveTo(0, -r * 0.92)
    ctx.quadraticCurveTo(r * 0.45, 0, 0, r)
    ctx.stroke()
    ellipse(ctx, -r * 0.35, -r * 0.3, r * 0.12, r * 0.3, 'rgba(255,255,255,0.45)', 0.2)
    stem(ctx, r, -r * 0.9)
  },
}

function sprite(ctx: Ctx, image: CanvasImageSource, r: number) {
  ctx.drawImage(image, -r * 1.2, -r * 1.2, r * 2.4, r * 2.4)
}

export function drawFruit(ctx: Ctx, kind: FruitKind, r: number, sprites: Sprites = {}) {
  const image = sprites[kind]
  if (image) sprite(ctx, image, r)
  else FRUITS[kind](ctx, r)
}

/**
 * Half of a fruit cut along the x axis of the (rotated) context.
 * @param tilt rotation of the fruit relative to the cut
 * @param side −1 — the half above the cut, 1 — below it
 */
export function drawHalf(ctx: Ctx, kind: FruitKind, r: number, tilt: number, side: 1 | -1, sprites: Sprites = {}) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(-2 * r, side === 1 ? 0 : -2 * r, 4 * r, 2 * r)
  ctx.clip()
  ctx.save()
  ctx.rotate(tilt)
  drawFruit(ctx, kind, r, sprites)
  ctx.restore()
  ellipse(ctx, 0, 0, r * 0.88, r * 0.3, FLESH[kind])
  ctx.restore()
}

/**
 * Dark ball with a red and a white rim, a cap, a sparkling fuse and a white cross: differs from the fruits in shape
 * and brightness, not only in colour.
 */
export function drawBomb(ctx: Ctx, r: number, time: number, sprites: Sprites = {}) {
  if (sprites.bomb) {
    sprite(ctx, sprites.bomb, r)
    return
  }
  ctx.fillStyle = '#0f172a'
  roundRect(ctx, -r * 0.3, -r * 1.22, r * 0.6, r * 0.4, r * 0.08)
  ctx.fill()
  ctx.strokeStyle = '#57534e'
  ctx.lineWidth = r * 0.12
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(0, -r * 1.2)
  ctx.quadraticCurveTo(r * 0.1, -r * 1.7, r * 0.6, -r * 1.6)
  ctx.stroke()

  ellipse(ctx, 0, 0, r, r, '#dc2626')
  ellipse(ctx, 0, 0, r * 0.87, r * 0.87, '#ffffff')
  ellipse(ctx, 0, 0, r * 0.8, r * 0.8, '#0f172a')
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = r * 0.17
  const d = r * 0.32
  ctx.beginPath()
  ctx.moveTo(-d, -d)
  ctx.lineTo(d, d)
  ctx.moveTo(d, -d)
  ctx.lineTo(-d, d)
  ctx.stroke()

  // spark: small rays that turn slowly, without flashing
  ctx.save()
  ctx.translate(r * 0.6, -r * 1.6)
  ctx.rotate(time * 2)
  ctx.strokeStyle = '#f59e0b'
  ctx.lineWidth = r * 0.08
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3)
    ctx.beginPath()
    ctx.moveTo(r * 0.08, 0)
    ctx.lineTo(r * (i % 2 ? 0.3 : 0.42), 0)
    ctx.stroke()
  }
  ctx.restore()
}

/** Parachute above an object of radius r; open — from 0 to 1 */
export function drawChute(ctx: Ctx, r: number, open: number) {
  const w = r * 1.7 * open
  const top = -r * 1.5 - r * 1.3 * open
  const rim = -r * 1.5
  ctx.strokeStyle = '#475569'
  ctx.lineWidth = 2
  ctx.beginPath()
  for (const k of [-1, -0.33, 0.33, 1]) {
    ctx.moveTo(w * k, rim)
    ctx.lineTo(0, -r * 0.8)
  }
  ctx.stroke()
  ctx.fillStyle = '#0ea5e9'
  ctx.strokeStyle = '#ffffff'
  ctx.beginPath()
  ctx.moveTo(-w, rim)
  ctx.bezierCurveTo(-w, top, w, top, w, rim)
  ctx.quadraticCurveTo(w * 0.66, rim - r * 0.25, w * 0.33, rim)
  ctx.quadraticCurveTo(0, rim - r * 0.25, -w * 0.33, rim)
  ctx.quadraticCurveTo(-w * 0.66, rim - r * 0.25, -w, rim)
  ctx.fill()
  ctx.stroke()
}
