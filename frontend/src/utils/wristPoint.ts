import type { HandFrame } from '@/types/landmarks'
import type { Point2D } from '@/types/game'

/**
 * Wrist (point 0) of the frame in screen coordinates 0..1.
 * The model frame is not mirrored but the screen is, so x is flipped.
 */
export function wristPoint(frame: HandFrame, mirrored = true): Point2D | null {
  const wrist = frame.landmarks?.[0]
  if (!wrist) return null
  return { x: mirrored ? 1 - wrist.x : wrist.x, y: wrist.y, timestamp: frame.timestamp }
}
