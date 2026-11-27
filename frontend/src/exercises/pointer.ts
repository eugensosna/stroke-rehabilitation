/**
 * Pointing with a straight finger ("Code Lock" game): a press is holding the finger on a digit.
 * Pure logic without Vue/DOM.
 */
import { OPPOSED_FINGERS, type Finger, type OpposedFinger } from '@/model/config'

/**
 * Pointing finger: the first straight finger from index to little finger (Φ_k < straightMax).
 * The thumb is not used.
 * @param Phi total finger flexion Φ_k, rad
 */
export function pointingFinger(Phi: Readonly<Record<Finger, number>>, straightMax: number): OpposedFinger | null {
  for (const k of OPPOSED_FINGERS) if (Phi[k] < straightMax) return k
  return null
}
