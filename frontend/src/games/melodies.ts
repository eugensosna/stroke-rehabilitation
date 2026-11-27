/**
 * Simple well-known melodies for the "Piano" game (isolated finger movements).
 * All tunes are traditional or by composers who died long ago, so they are in the public domain.
 * Each melody fits into five notes C4–G4, one note per finger: thumb = C, index = D, middle = E,
 * ring = F, little = G. Rhythm is not used: the next note waits until the patient presses the key.
 */
import type { Finger } from '@/model/config'

export type MelodyId = 'odeToJoy' | 'maryLamb' | 'frereJacques' | 'jingleBells' | 'haenschenKlein'

/** 'free' — free play: random keys, no melody */
export type MelodyChoice = MelodyId | 'free'

export interface Melody {
  id: MelodyId
  /** Notes as fingers 1..5 (C, D, E, F, G) */
  notes: Finger[]
}

/** Note frequency (equal temperament, A4 = 440 Hz) by finger */
export const NOTE_FREQ: Record<Finger, number> = {
  1: 261.63, // C4
  2: 293.66, // D4
  3: 329.63, // E4
  4: 349.23, // F4
  5: 392.0, // G4
}

/** Note names are translated: C D E F G (de, en) or До Ре Мі Фа Соль (uk) */
export const NOTE_KEYS: Record<Finger, string> = { 1: 'c', 2: 'd', 3: 'e', 4: 'f', 5: 'g' }

const C = 1 as const
const D = 2 as const
const E = 3 as const
const F = 4 as const
const G = 5 as const

export const MELODIES: Melody[] = [
  {
    // Beethoven, Symphony No. 9 — main theme
    id: 'odeToJoy',
    notes: [E, E, F, G, G, F, E, D, C, C, D, E, E, D, D, E, E, F, G, G, F, E, D, C, C, D, E, D, C, C],
  },
  {
    // traditional nursery rhyme (S. J. Hale, 1830)
    id: 'maryLamb',
    notes: [E, D, C, D, E, E, E, D, D, D, E, G, G, E, D, C, D, E, E, E, E, D, D, E, D, C],
  },
  {
    // traditional French round, first two phrases
    id: 'frereJacques',
    notes: [C, D, E, C, C, D, E, C, E, F, G, E, F, G],
  },
  {
    // J. Pierpont, 1857 — chorus
    id: 'jingleBells',
    notes: [E, E, E, E, E, E, E, G, C, D, E, F, F, F, F, F, E, E, E, E, D, D, E, D, G],
  },
  {
    // traditional German children's song
    id: 'haenschenKlein',
    notes: [G, E, E, F, D, D, C, D, E, F, G, G, G, G, E, E, F, D, D, C, E, G, G, C],
  },
]

export const MELODY_BY_ID: Record<MelodyId, Melody> = Object.fromEntries(MELODIES.map((m) => [m.id, m])) as Record<
  MelodyId,
  Melody
>

/**
 * Notes of a melody that the patient can play: fingers without a sufficient calibration range are skipped.
 * Returns an empty array if no note is playable.
 */
export function playableNotes(melody: Melody, available: readonly Finger[]): Finger[] {
  return melody.notes.filter((k) => available.includes(k))
}

/** Next random key for free play: an available finger different from the previous one (if possible) */
export function randomNote(available: readonly Finger[], previous: Finger | null, rng: () => number = Math.random): Finger | null {
  if (available.length === 0) return null
  const pool = available.length > 1 ? available.filter((k) => k !== previous) : [...available]
  return pool[Math.floor(rng() * pool.length)] ?? pool[0]!
}
