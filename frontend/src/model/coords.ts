/**
 * Coordinate system (section "Coordinate system", isotropic coordinates formula).
 */
import type { Finger } from './config'

/** A point in three-dimensional space */
export interface Vec3 {
  x: number
  y: number
  z: number
}

/** Number of MediaPipe hand landmarks */
export const LANDMARK_COUNT = 21
/** Wrist */
export const WRIST = 0

/** Tip of the k-th finger: point 4k */
export const tipIndex = (k: Finger): number => 4 * k
/** Metacarpophalangeal joint of finger k ≥ 2 (for the thumb — point 1): 4k − 3 */
export const mcpIndex = (k: Finger): number => 4 * k - 3

/**
 * Isotropic coordinates P_i = (x_i·W, y_i·H, z_i·W) (isotropic coordinates formula).
 * @param landmarks MediaPipe normalised coordinates (21 points)
 * @param W frame width, px
 * @param H frame height, px
 */
export function toIsotropic(landmarks: readonly Vec3[], W: number, H: number): Vec3[] {
  return landmarks.map((p) => ({ x: p.x * W, y: p.y * H, z: p.z * W }))
}

/** Vector difference a − b */
export const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })
/** Dot product */
export const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z
/** Euclidean norm ‖a‖ */
export const norm = (a: Vec3): number => Math.hypot(a.x, a.y, a.z)
/** Distance ‖a − b‖ */
export const dist = (a: Vec3, b: Vec3): number => norm(sub(a, b))
/** Distance in the image plane (without z) */
export const dist2d = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y)
