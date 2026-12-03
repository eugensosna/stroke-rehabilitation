// User profile and aggregated statistics. Contract — docs/api-profile.md.

export type StatsPeriod = '7d' | '30d' | 'all'

export interface ProfileRank {
  level: number
  title: string
  playTimeMin: number
  /** Threshold of the next level, min; null — highest level */
  nextLevelMin: number | null
  progressPct: number
}

export interface UserProfile {
  id: number
  email: string
  /** Nickname */
  name: string | null
  fullName: string
  bio: string | null
  /** "preset:<id>", image data URL or null */
  avatar: string | null
  /** How the account was registered */
  authProvider: 'LOCAL' | 'GOOGLE' | null
  /** false — a Google account that has not created a password yet */
  hasPassword: boolean
  role: string | null
  registeredAt: string | null
  rank: ProfileRank
}

/** PATCH /api/user/profile: only the changed fields; "" in bio/avatar — clear it */
export interface ProfileUpdate {
  name?: string
  fullName?: string
  bio?: string
  avatar?: string
}

export interface StatsTotals {
  playTimeMin: number
  sessions: number
  activeDays: number
  currentStreakDays: number
  longestStreakDays: number
  attempts: number
  successes: number
  successRatePct: number | null
}

export interface StatsSummary {
  playTimeMin: number
  sessions: number
  activeDays: number
  attempts: number
  successes: number
  successRatePct: number | null
}

export interface StatsDay {
  /** YYYY-MM-DD in the time zone of the request */
  date: string
  sessions: number
  playTimeMin: number
  attempts: number
  successes: number
}

export interface StatsWeekday {
  /** 1 — Monday … 7 — Sunday */
  weekday: number
  sessions: number
}

export interface StatsGame {
  gameId: string
  kind: 'exercise' | 'arcade'
  sessions: number
  playTimeMin: number
  attempts: number
  successes: number
  successRatePct: number | null
}

export interface UserStats {
  period: StatsPeriod
  timezone: string
  from: string
  to: string
  totals: StatsTotals
  summary: StatsSummary
  daily: StatsDay[]
  weekday: StatsWeekday[]
  byGame: StatsGame[]
}
