// Маскування чутливих полів перед виведенням у консоль (паролі, токени, Google credential).

const SENSITIVE_KEYS = /pass(word)?|token|credential|secret|authorization/i

/** Копія значення без паролів і токенів; JSON-рядки розбираються й маскуються так само */
export function redact(value: unknown): unknown {
  if (typeof value === 'string') {
    try {
      return JSON.stringify(redact(JSON.parse(value)))
    } catch {
      return value
    }
  }
  if (Array.isArray(value)) return value.map(redact)
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, SENSITIVE_KEYS.test(k) ? '***' : redact(v)]),
    )
  }
  return value
}
