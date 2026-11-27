/**
 * Normalisation by hand size (section "Normalisation by hand size").
 */
import { dist, mcpIndex, WRIST, type Vec3 } from './coords'

/**
 * Hand scale factor s = ‖P9 − P0‖ (scale factor formula):
 * distance from the wrist to the metacarpophalangeal joint of the middle finger.
 */
export function handScale(P: readonly Vec3[]): number {
  return dist(P[mcpIndex(3)], P[WRIST])
}
