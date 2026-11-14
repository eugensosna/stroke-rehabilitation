/**
 * Вказування прямим пальцем (гра «Кодовий замок»): натискання — утримання пальця на цифрі.
 * Чиста логіка без Vue/DOM.
 */
import { OPPOSED_FINGERS, type Finger, type OpposedFinger } from '@/model/config'

/**
 * Палець-вказівник: перший прямий палець від вказівного до мізинця (Φ_k < straightMax).
 * Великий палець не використовується.
 * @param Phi сумарне згинання пальців Φ_k, рад
 */
export function pointingFinger(Phi: Readonly<Record<Finger, number>>, straightMax: number): OpposedFinger | null {
  for (const k of OPPOSED_FINGERS) if (Phi[k] < straightMax) return k
  return null
}
