/** Geometry of a cut: the way of the hand between two camera frames against a round object */

export interface Point {
  x: number
  y: number
}

/** Speed of the movement from a to b, units/s; 0 if no time has passed */
export const speed = (a: Point, b: Point, dt: number): number => (dt > 0 ? Math.hypot(b.x - a.x, b.y - a.y) / dt : 0)

/**
 * Where the segment a → b enters the circle: 0 — at its start, 1 — at its end; null — it does not touch the circle.
 * The whole segment is checked: a fast hand may jump over the object between two frames.
 */
export function segmentHit(a: Point, b: Point, center: Point, r: number): number | null {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const fx = a.x - center.x
  const fy = a.y - center.y
  const c = fx * fx + fy * fy - r * r
  if (c <= 0) return 0
  const len2 = dx * dx + dy * dy
  if (len2 === 0) return null
  const half = fx * dx + fy * dy
  const disc = half * half - len2 * c
  if (disc < 0) return null
  const k = (-half - Math.sqrt(disc)) / len2
  return k >= 0 && k <= 1 ? k : null
}
