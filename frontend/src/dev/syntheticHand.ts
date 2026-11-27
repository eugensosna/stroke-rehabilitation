/**
 * Synthetic hand generator (21 landmarks in MediaPipe normalised coordinates)
 * with finger flexion parameters — for tests of the model, the exercise engine and the mock server.
 *
 * A file without dependencies so that it can also run in Node (scripts/mock-landmarks-ws.ts).
 */

export interface P3 {
  x: number
  y: number
  z: number
}

export type FingerNo = 1 | 2 | 3 | 4 | 5

export interface SyntheticHandParams {
  /** Flexion degree of each finger, 0 — straight, 1 — maximally bent */
  flex?: Partial<Record<FingerNo, number>>
  /** Approach of the thumb tip to the tip of finger k (0..1) */
  thumbTo?: { k: 2 | 3 | 4 | 5; amount: number }
  /** Wrist position in the frame, normalised coordinates */
  cx?: number
  cy?: number
  /** Scale s = ‖P9 − P0‖, px */
  size?: number
  /** Frame width and height, px */
  W?: number
  H?: number
  /** Hand rotation in the image plane, rad */
  rotation?: number
  /** Mirror along x */
  mirror?: boolean
  /** Standard deviation of Gaussian noise, px */
  noise?: number
  /** Random number generator 0..1 (for noise) */
  rng?: () => number
}

/** Deterministic pseudo-random number generator (mulberry32) */
export function seededRng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function gauss(rng: () => number): number {
  const u = Math.max(rng(), 1e-12)
  const v = rng()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

const add = (a: P3, b: P3): P3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z })
const mul = (a: P3, k: number): P3 => ({ x: a.x * k, y: a.y * k, z: a.z * k })
const lerp = (a: P3, b: P3, k: number): P3 => add(a, mul(add(b, mul(a, -1)), k))
const unit = (a: P3): P3 => mul(a, 1 / Math.hypot(a.x, a.y, a.z))

/** Direction rotated by angle θ from base towards bend (bend ⟂ base) */
const bendDir = (base: P3, bend: P3, theta: number): P3 =>
  add(mul(base, Math.cos(theta)), mul(bend, Math.sin(theta)))

// Geometry in units of s; palm towards the camera, fingers up (−y), flexion towards the camera (−z)
const MCP: Record<2 | 3 | 4 | 5, P3> = {
  2: { x: -0.32, y: -0.95, z: 0 },
  3: { x: 0, y: -1, z: 0 },
  4: { x: 0.26, y: -0.93, z: 0 },
  5: { x: 0.48, y: -0.8, z: 0 },
}
const SEGMENTS: Record<2 | 3 | 4 | 5, [number, number, number]> = {
  2: [0.45, 0.27, 0.2],
  3: [0.5, 0.3, 0.22],
  4: [0.47, 0.28, 0.2],
  5: [0.37, 0.22, 0.18],
}
/** Maximum MCP, PIP, DIP angles, rad */
const MAX_ANGLES: [number, number, number] = [(85 * Math.PI) / 180, (100 * Math.PI) / 180, (70 * Math.PI) / 180]
const THUMB_MAX: [number, number] = [(55 * Math.PI) / 180, (75 * Math.PI) / 180]
const TOWARD_CAMERA: P3 = { x: 0, y: 0, z: -1 }

/** 21 hand points in units of s centred at the wrist (without projection onto the frame) */
export function handGeometry(params: Pick<SyntheticHandParams, 'flex' | 'thumbTo'> = {}): P3[] {
  const flex = params.flex ?? {}
  const P: P3[] = new Array(21)
  P[0] = { x: 0, y: 0, z: 0 }

  for (const k of [2, 3, 4, 5] as const) {
    const f = Math.min(1, Math.max(0, flex[k] ?? 0))
    const mcp = MCP[k]
    const base = unit(mcp)
    let theta = 0
    let prev = mcp
    const m = 4 * k - 3
    P[m] = mcp
    SEGMENTS[k].forEach((len, j) => {
      theta += f * MAX_ANGLES[j]
      prev = add(prev, mul(bendDir(base, TOWARD_CAMERA, theta), len))
      P[m + 1 + j] = prev
    })
  }

  // thumb: 1 — carpometacarpal, 2 — metacarpophalangeal, 3 — interphalangeal, 4 — tip
  const ft = Math.min(1, Math.max(0, flex[1] ?? 0))
  P[1] = { x: -0.3, y: -0.3, z: 0 }
  const tBase = unit({ x: -0.55, y: -0.6, z: 0 })
  // thumb flexion — towards the palm and the camera
  const tBendRaw = { x: 0.7, y: 0, z: -0.7 }
  const proj = tBendRaw.x * tBase.x + tBendRaw.y * tBase.y
  const tBend = unit(add(tBendRaw, mul(tBase, -proj)))
  P[2] = add(P[1], mul(tBase, 0.35))
  const th1 = ft * THUMB_MAX[0]
  P[3] = add(P[2], mul(bendDir(tBase, tBend, th1), 0.3))
  P[4] = add(P[3], mul(bendDir(tBase, tBend, th1 + ft * THUMB_MAX[1]), 0.25))

  if (params.thumbTo && params.thumbTo.amount > 0) {
    const a = Math.min(1, params.thumbTo.amount)
    const target = P[4 * params.thumbTo.k]
    const newTip = lerp(P[4], target, a)
    const mid = lerp(P[2], newTip, 0.55)
    P[3] = lerp(P[3], mid, a)
    P[4] = newTip
  }
  return P
}

/** Synthetic landmarks in MediaPipe normalised coordinates */
export function syntheticHand(params: SyntheticHandParams = {}): P3[] {
  const W = params.W ?? 640
  const H = params.H ?? 480
  const size = params.size ?? 120
  const cx = (params.cx ?? 0.5) * W
  const cy = (params.cy ?? 0.75) * H
  const rot = params.rotation ?? 0
  const c = Math.cos(rot)
  const s = Math.sin(rot)
  const noise = params.noise ?? 0
  const rng = params.rng ?? Math.random

  return handGeometry(params).map((p) => {
    let px = (p.x * c - p.y * s) * size + cx
    let py = (p.x * s + p.y * c) * size + cy
    let pz = p.z * size
    if (noise > 0) {
      px += gauss(rng) * noise
      py += gauss(rng) * noise
      pz += gauss(rng) * noise
    }
    const x = px / W
    return { x: params.mirror ? 1 - x : x, y: py / H, z: pz / W }
  })
}
