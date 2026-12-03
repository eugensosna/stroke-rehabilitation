// Mock profile data for mock mode (VITE_USE_MOCKS=true) and tests. Format — docs/api-profile.md.
// Statistics are built from a deterministic set of sessions in the same way as in the backend (ProfileService).
import type { ProfileRank, StatsGame, StatsPeriod, UserProfile, UserStats } from '@/types/profile'

export interface MockSession {
  gameId: string
  kind: 'exercise' | 'arcade'
  /** YYYY-MM-DD */
  date: string
  minutes: number
  attempts: number
  successes: number
}

const RANK_MIN = [0, 60, 300, 900, 1800, 3600]
const RANK_TITLE = ['Новачок', 'Початківець', 'Активний', 'Наполегливий', 'Досвідчений', 'Майстер']

export function mockRank(playTimeMin: number): ProfileRank {
  let i = 0
  while (i + 1 < RANK_MIN.length && playTimeMin >= RANK_MIN[i + 1]!) i++
  const next = i + 1 < RANK_MIN.length ? RANK_MIN[i + 1]! : null
  const progress = next === null ? 100 : Math.floor(((playTimeMin - RANK_MIN[i]!) * 100) / (next - RANK_MIN[i]!))
  return { level: i + 1, title: RANK_TITLE[i]!, playTimeMin: round1(playTimeMin), nextLevelMin: next, progressPct: clampPct(progress) }
}

export const MOCK_PROFILE: UserProfile = {
  id: 10001,
  email: 'olena@example.com',
  name: 'olena_k',
  fullName: 'Олена Коваленко',
  bio: 'Відновлюю моторику правої руки після інсульту. Займаюся щоранку.',
  avatar: 'preset:owl',
  authProvider: 'GOOGLE',
  hasPassword: false,
  role: 'PATIENT',
  registeredAt: '2026-07-17T08:15:00Z',
  rank: mockRank(0),
}

const GAMES: { gameId: string; kind: 'exercise' | 'arcade'; rate: number }[] = [
  { gameId: 'keypad', kind: 'exercise', rate: 0.82 },
  { gameId: 'pinch', kind: 'exercise', rate: 0.74 },
  { gameId: 'openClose', kind: 'exercise', rate: 0.68 },
  { gameId: 'arkade', kind: 'arcade', rate: 0 },
]

/** Seeded pseudo-random number generator (mulberry32) */
function rng(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Sessions for the last `days` days up to and including `today`; some days have no training */
export function mockSessions(today: Date, days = 120, seed = 42): MockSession[] {
  const r = rng(seed)
  const sessions: MockSession[] = []
  for (let back = days - 1; back >= 0; back--) {
    const date = addDays(today, -back)
    // the probability of training grows over time: a habit forms
    if (r() > 0.45 + 0.4 * (1 - back / days)) continue
    const count = 1 + Math.floor(r() * 3)
    for (let i = 0; i < count; i++) {
      const g = GAMES[Math.floor(r() * GAMES.length)]!
      const minutes = round1(4 + r() * 12)
      const attempts = g.kind === 'exercise' ? 15 + Math.floor(r() * 25) : 0
      // the success rate gradually increases
      const rate = Math.min(0.97, g.rate - 0.12 * (back / days) + (r() - 0.5) * 0.1)
      sessions.push({ gameId: g.gameId, kind: g.kind, date: isoDate(date), minutes, attempts, successes: Math.round(attempts * rate) })
    }
  }
  return sessions
}

/** Aggregation of sessions into the GET /api/user/stats response */
export function aggregateStats(sessions: MockSession[], period: StatsPeriod, today: Date, timezone = 'UTC'): UserStats {
  const todayIso = isoDate(today)
  const dates = [...new Set(sessions.map((s) => s.date))].sort()
  const [current, longest] = streaks(new Set(dates), today)
  const attempts = sum(sessions, 'attempts')
  const successes = sum(sessions, 'successes')

  const from = period === 'all' ? (dates[0] ?? todayIso) : isoDate(addDays(today, -(period === '7d' ? 6 : 29)))
  const inPeriod = sessions.filter((s) => s.date >= from && s.date <= todayIso)

  const daily = []
  for (let d = parseIso(from); isoDate(d) <= todayIso; d = addDays(d, 1)) {
    const day = inPeriod.filter((s) => s.date === isoDate(d))
    daily.push({
      date: isoDate(d),
      sessions: day.length,
      playTimeMin: round1(sum(day, 'minutes')),
      attempts: sum(day, 'attempts'),
      successes: sum(day, 'successes'),
    })
  }
  const weekday = Array.from({ length: 7 }, (_, i) => ({
    weekday: i + 1,
    sessions: inPeriod.filter((s) => ((parseIso(s.date).getUTCDay() + 6) % 7) === i).length,
  }))
  const byGameMap = new Map<string, StatsGame>()
  for (const s of inPeriod) {
    const key = `${s.kind}:${s.gameId}`
    const g = byGameMap.get(key) ?? { gameId: s.gameId, kind: s.kind, sessions: 0, playTimeMin: 0, attempts: 0, successes: 0, successRatePct: null }
    g.sessions++
    g.playTimeMin = round1(g.playTimeMin + s.minutes)
    g.attempts += s.attempts
    g.successes += s.successes
    g.successRatePct = rate(g.successes, g.attempts)
    byGameMap.set(key, g)
  }
  const pAttempts = sum(inPeriod, 'attempts')
  const pSuccesses = sum(inPeriod, 'successes')
  return {
    period,
    timezone,
    from,
    to: todayIso,
    totals: {
      playTimeMin: round1(sum(sessions, 'minutes')),
      sessions: sessions.length,
      activeDays: dates.length,
      currentStreakDays: current,
      longestStreakDays: longest,
      attempts,
      successes,
      successRatePct: rate(successes, attempts),
    },
    summary: {
      playTimeMin: round1(sum(inPeriod, 'minutes')),
      sessions: inPeriod.length,
      activeDays: new Set(inPeriod.map((s) => s.date)).size,
      attempts: pAttempts,
      successes: pSuccesses,
      successRatePct: rate(pSuccesses, pAttempts),
    },
    daily,
    weekday,
    byGame: [...byGameMap.values()].sort((a, b) => b.sessions - a.sessions),
  }
}

/** [current, longest] streaks of consecutive days; the current one stays alive until the end of the next day */
export function streaks(dates: Set<string>, today: Date): [number, number] {
  let longest = 0
  let run = 0
  let prev: string | null = null
  for (const d of [...dates].sort()) {
    run = prev !== null && isoDate(addDays(parseIso(prev), 1)) === d ? run + 1 : 1
    longest = Math.max(longest, run)
    prev = d
  }
  let current = 0
  let d = dates.has(isoDate(today)) ? today : addDays(today, -1)
  while (dates.has(isoDate(d))) {
    current++
    d = addDays(d, -1)
  }
  return [current, longest]
}

// ── dates in UTC so that the result does not depend on the machine time zone
export function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10)
}

function parseIso(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`)
}

function addDays(d: Date, n: number): Date {
  const r = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
  r.setUTCDate(r.getUTCDate() + n)
  return r
}

function sum<K extends 'minutes' | 'attempts' | 'successes'>(list: MockSession[], key: K): number {
  return list.reduce((acc, s) => acc + s[key], 0)
}

function rate(successes: number, attempts: number): number | null {
  return attempts > 0 ? round1((successes * 100) / attempts) : null
}

function round1(v: number): number {
  return Math.round(v * 10) / 10
}

function clampPct(v: number): number {
  return Math.max(0, Math.min(100, v))
}
