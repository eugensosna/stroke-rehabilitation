// Профіль користувача і зведена статистика. Контракт — docs/api-profile.md.

export type StatsPeriod = '7d' | '30d' | 'all'

export interface ProfileRank {
  level: number
  title: string
  playTimeMin: number
  /** Поріг наступного рівня, хв; null — найвищий рівень */
  nextLevelMin: number | null
  progressPct: number
}

export interface UserProfile {
  id: number
  email: string
  /** Нікнейм */
  name: string | null
  fullName: string
  bio: string | null
  /** "preset:<id>", data URL зображення або null */
  avatar: string | null
  authProvider: 'LOCAL' | 'GOOGLE' | null
  role: string | null
  registeredAt: string | null
  rank: ProfileRank
}

/** PATCH /api/user/profile: лише змінені поля; "" у bio/avatar — очистити */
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
  /** YYYY-MM-DD у часовому поясі запиту */
  date: string
  sessions: number
  playTimeMin: number
  attempts: number
  successes: number
}

export interface StatsWeekday {
  /** 1 — понеділок … 7 — неділя */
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
