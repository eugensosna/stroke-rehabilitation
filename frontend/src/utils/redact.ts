// Masking of sensitive fields before printing to the console (passwords, tokens, Google credential).

const SENSITIVE_KEYS = /pass(word)?|token|credential|secret|authorization/i

/** Copy of the value without passwords and tokens; JSON strings are parsed and masked the same way */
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
