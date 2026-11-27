/**
 * Isolation of finger movement (section "Isolation of finger movement").
 */
import { FINGERS, type Finger } from './config'

/**
 * Isolation metric I_k = 1 − (1/4)·Σ_{j≠k} min(1, ΔΦ_j/ΔΦ_k) (isolation formula).
 * @param k target finger
 * @param deltaPhi ranges ΔΦ_j of the total flexion angle of each finger during the repetition, rad
 * @param eps ΔΦ_k below which the target finger movement is considered absent — then I_k = 0
 */
export function isolationIndex(k: Finger, deltaPhi: Record<Finger, number>, eps = 1e-6): number {
  const dk = deltaPhi[k]
  if (!(dk > eps)) return 0
  let sum = 0
  for (const j of FINGERS) {
    if (j === k) continue
    sum += Math.min(1, Math.max(0, deltaPhi[j]) / dk)
  }
  return 1 - sum / 4
}

/**
 * Fingers that moved noticeably during the movement of the target finger: ΔΦ_j/ΔΦ_k ≥ ratio.
 * Used for the "another finger moved" hint.
 */
export function movedFingers(
  k: Finger,
  deltaPhi: Record<Finger, number>,
  ratio: number,
  eps = 1e-6,
): Finger[] {
  const dk = deltaPhi[k]
  return FINGERS.filter((j) => {
    if (j === k) return false
    if (!(dk > eps)) return deltaPhi[j] > eps
    return deltaPhi[j] / dk >= ratio
  })
}
