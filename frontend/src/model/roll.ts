/**
 * R — rotation of the hand about the forearm that points at the camera (pronation and supination): the direction of
 * the knuckle line from the little finger (point 17) to the index finger (point 5) in the image plane.
 */
import { dist, dist2d, mcpIndex, type Vec3 } from './coords'

/**
 * Smallest visible part of the knuckle line ‖P5 − P17‖_xy / ‖P5 − P17‖. Below it the line points at the camera and its
 * direction in the image is mostly noise. Initial value, to be refined on recordings.
 */
export const ROLL_MIN_PROJECTION = 0.35

const INDEX = mcpIndex(2)
const LITTLE = mcpIndex(5)

/** Visible part of the knuckle line, 0..1 */
export function knuckleProjection(P: readonly Vec3[], eps = 1e-9): number {
  const length = dist(P[INDEX], P[LITTLE])
  return length > eps ? dist2d(P[INDEX], P[LITTLE]) / length : 0
}

/**
 * Angle in one frame, −π..π rad: 0 — the index knuckle is exactly above the little one (thumb up), positive — tilted
 * clockwise in the unmirrored frame.
 */
export function knuckleAngle(P: readonly Vec3[]): number {
  return Math.atan2(P[INDEX].x - P[LITTLE].x, P[LITTLE].y - P[INDEX].y)
}

/** The same angle within −π..π */
export const wrapAngle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a))

export interface Roll {
  /** Continuous angle, rad; null — there has been no reliable frame yet */
  angle: number | null
  /** false — the knuckle line is too short in the image, `angle` is the last reliable one */
  reliable: boolean
}

/** Continuous angle over the frames: it does not jump between −π and π */
export class RollTracker {
  private last: number | null = null
  private near = 0

  constructor(private readonly minProjection = ROLL_MIN_PROJECTION) {}

  /** @param near the next angle is the one of its full turns that is closest to this value, rad */
  reset(near = 0): void {
    this.last = null
    this.near = near
  }

  /** @param P isotropic filtered coordinates of a frame with a hand */
  update(P: readonly Vec3[]): Roll {
    const reliable = knuckleProjection(P) >= this.minProjection
    if (reliable) {
      const raw = knuckleAngle(P)
      const from = this.last ?? this.near
      this.last = from + wrapAngle(raw - from)
    }
    return { angle: this.last, reliable }
  }
}
