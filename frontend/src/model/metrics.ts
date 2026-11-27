/**
 * Instantaneous kinematic metrics (section "Kinematic metrics of hand movement").
 * Angles are in radians; they are converted to degrees only for reports (`toDegrees`).
 */
import { FINGERS, OPPOSED_FINGERS, type Finger, type OpposedFinger } from './config'
import { dist, dist2d, dot, mcpIndex, norm, sub, tipIndex, WRIST, type Vec3 } from './coords'
import { handScale } from './scale'

/** Radians → degrees (for reports only) */
export const toDegrees = (rad: number): number => (rad * 180) / Math.PI

/**
 * Joint flexion angle φ(a, b, c) = π − arccos(((P_a − P_b)·(P_c − P_b)) / (‖P_a − P_b‖·‖P_c − P_b‖))
 * (flexion angle formula). The arccos argument is clamped to [−1; 1].
 * For degenerate zero-length vectors it returns 0 (the joint is considered straight).
 */
export function jointAngle(Pa: Vec3, Pb: Vec3, Pc: Vec3, eps = 1e-9): number {
  const u = sub(Pa, Pb)
  const v = sub(Pc, Pb)
  const nu = norm(u)
  const nv = norm(v)
  if (nu < eps || nv < eps) return 0
  const cos = Math.min(1, Math.max(-1, dot(u, v) / (nu * nv)))
  return Math.PI - Math.acos(cos)
}

/**
 * Point triples for the finger joints (section "Flexion angles of finger joints"):
 * for k ≥ 2 — φ(0, 4k−3, 4k−2), φ(4k−3, 4k−2, 4k−1), φ(4k−2, 4k−1, 4k);
 * for the thumb — φ(1, 2, 3), φ(2, 3, 4).
 */
export function jointTriples(k: Finger): [number, number, number][] {
  if (k === 1) {
    return [
      [1, 2, 3],
      [2, 3, 4],
    ]
  }
  const m = mcpIndex(k)
  return [
    [WRIST, m, m + 1],
    [m, m + 1, m + 2],
    [m + 1, m + 2, m + 3],
  ]
}

/** Angles of all joints of the k-th finger, rad */
export function fingerJointAngles(P: readonly Vec3[], k: Finger, eps?: number): number[] {
  return jointTriples(k).map(([a, b, c]) => jointAngle(P[a], P[b], P[c], eps))
}

/** Total finger flexion Φ_k = Σ_{j∈J_k} φ_j (total flexion formula) */
export function fingerFlexion(P: readonly Vec3[], k: Finger, eps?: number): number {
  return fingerJointAngles(P, k, eps).reduce((a, b) => a + b, 0)
}

/**
 * Normalised distance between the thumb tip and the tip of the k-th finger
 * d_k = ‖P4 − P4k‖ / s, k = 2..5 (tip distance formula).
 */
export function tipDistance(P: readonly Vec3[], k: OpposedFinger, s: number): number {
  return dist(P[tipIndex(1)], P[tipIndex(k)]) / s
}

/** Hand openness O = (1/5)·Σ_{k=1..5} ‖P4k − P0‖ / s (openness formula) */
export function openness(P: readonly Vec3[], s: number): number {
  return FINGERS.reduce((acc, k) => acc + dist(P[tipIndex(k)], P[WRIST]), 0) / (5 * s)
}

/**
 * Ratio of the palm width in the image plane ‖P5 − P17‖_xy to s.
 * A small value means the hand is turned edge-on to the camera (hint for the patient).
 */
export function palmWidthRatio(P: readonly Vec3[], s: number): number {
  return dist2d(P[mcpIndex(2)], P[mcpIndex(5)]) / s
}

/** Instantaneous metrics of one frame */
export interface FrameMetrics {
  /** s — hand scale factor (isotropic pixels) */
  s: number
  /** Joint angles of each finger, rad */
  joints: Record<Finger, number[]>
  /** Φ_k — total finger flexion, rad */
  Phi: Record<Finger, number>
  /** Φ̄ = (1/5)·ΣΦ_k, rad */
  PhiMean: number
  /** d_k, k = 2..5, fractions of s */
  d: Record<OpposedFinger, number>
  /** O — hand openness, fractions of s */
  O: number
  /** Palm width in the image plane / s */
  palmWidthRatio: number
}

/**
 * All instantaneous metrics of a frame from isotropic (filtered) coordinates.
 * @returns null if the scale factor is degenerate (s ≈ 0)
 */
export function computeFrameMetrics(P: readonly Vec3[], eps = 1e-9): FrameMetrics | null {
  const s = handScale(P)
  if (!(s > eps)) return null
  const joints = {} as Record<Finger, number[]>
  const Phi = {} as Record<Finger, number>
  for (const k of FINGERS) {
    joints[k] = fingerJointAngles(P, k, eps)
    Phi[k] = joints[k].reduce((a, b) => a + b, 0)
  }
  const d = {} as Record<OpposedFinger, number>
  for (const k of OPPOSED_FINGERS) d[k] = tipDistance(P, k, s)
  return {
    s,
    joints,
    Phi,
    PhiMean: FINGERS.reduce((acc, k) => acc + Phi[k], 0) / 5,
    d,
    O: openness(P, s),
    palmWidthRatio: palmWidthRatio(P, s),
  }
}
