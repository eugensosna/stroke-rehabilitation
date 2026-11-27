import { describe, expect, it } from 'vitest'
import { MELODIES, MELODY_BY_ID, NOTE_FREQ, playableNotes, randomNote } from '@/games/melodies'
import de from '@/i18n/locales/de'
import en from '@/i18n/locales/en'
import uk from '@/i18n/locales/uk'

describe('piano melodies', () => {
  it('every melody uses only the five finger keys and has a title in every language', () => {
    for (const m of MELODIES) {
      expect(m.notes.length).toBeGreaterThan(5)
      for (const k of m.notes) expect([1, 2, 3, 4, 5]).toContain(k)
      for (const dict of [de, en, uk]) expect(dict.games.piano.melodies[m.id]).toBeTruthy()
    }
  })

  it('notes rise from C4 to G4', () => {
    const f = [1, 2, 3, 4, 5].map((k) => NOTE_FREQ[k as 1 | 2 | 3 | 4 | 5])
    expect([...f].sort((a, b) => a - b)).toEqual(f)
    expect(f[0]).toBeCloseTo(261.63, 1)
  })

  it('fingers without a calibration range are skipped', () => {
    const ode = MELODY_BY_ID.odeToJoy
    expect(playableNotes(ode, [1, 2, 3, 4, 5])).toEqual(ode.notes)
    expect(playableNotes(ode, [3, 5])).toEqual(ode.notes.filter((k) => k === 3 || k === 5))
    expect(playableNotes(ode, [])).toEqual([])
  })

  it('free play picks an available key that differs from the previous one', () => {
    let seed = 1
    const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    let prev = randomNote([2, 3, 4], null, rng)
    for (let i = 0; i < 50; i++) {
      const next = randomNote([2, 3, 4], prev, rng)
      expect([2, 3, 4]).toContain(next)
      expect(next).not.toBe(prev)
      prev = next
    }
    expect(randomNote([4], 4, rng)).toBe(4)
    expect(randomNote([], null, rng)).toBeNull()
  })
})
