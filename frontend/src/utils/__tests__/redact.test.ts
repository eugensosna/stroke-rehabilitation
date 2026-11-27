import { describe, expect, it } from 'vitest'
import { redact } from '../redact'

describe('redact', () => {
  it('masks passwords and tokens in nested objects', () => {
    expect(
      redact({ email: 'a@b.c', password: 'x', nested: { refreshToken: 'r', ok: 1 }, list: [{ accessToken: 't' }] }),
    ).toEqual({ email: 'a@b.c', password: '***', nested: { refreshToken: '***', ok: 1 }, list: [{ accessToken: '***' }] })
  })

  it('masks JSON request bodies passed as strings', () => {
    expect(redact('{"credential":"id-token","acceptPrivacy":true}')).toBe('{"credential":"***","acceptPrivacy":true}')
  })

  it('keeps primitives and non-JSON strings', () => {
    expect(redact('plain text')).toBe('plain text')
    expect(redact(42)).toBe(42)
    expect(redact(null)).toBe(null)
  })
})
