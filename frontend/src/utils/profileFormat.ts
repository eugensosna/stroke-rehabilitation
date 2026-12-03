// Formatting of profile data in the UI language.
import { EXERCISES } from '@/exercises/definitions'
import { localeTag, t } from '@/i18n'
import type { ExerciseId } from '@/types/exercise'
import type { StatsGame } from '@/types/profile'

/** Ukrainian plural forms: one / few (2–4) / many */
export function plural(n: number, one: string, few: string, many: string): string {
  const abs = Math.abs(n) % 100
  const last = abs % 10
  if (abs > 10 && abs < 20) return many
  if (last === 1) return one
  if (last >= 2 && last <= 4) return few
  return many
}

/** Minutes → "42 h 15 min", "35 min", "0 min" */
export function formatPlayTime(minutes: number): string {
  const total = Math.max(0, Math.round(minutes))
  const h = Math.floor(total / 60)
  const m = total % 60
  if (h === 0) return t('units.min', { n: m })
  return m === 0 ? t('units.hours', { n: h }) : t('units.hoursMin', { h, m })
}

/** Short form for chart axes: "45 min", "1.5 h" */
export function formatMinutesShort(minutes: number): string {
  if (minutes < 60) return t('units.min', { n: Math.round(minutes) })
  return t('units.hours', { n: (minutes / 60).toLocaleString(localeTag(), { maximumFractionDigits: 1 }) })
}

export function formatDate(iso: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString(localeTag(), { day: 'numeric', month: 'long', year: 'numeric' })
}

export function formatPercent(v: number | null): string {
  return v === null ? '—' : `${v.toLocaleString(localeTag(), { maximumFractionDigits: 1 })}%`
}

/** Short weekday names in the UI language, starting on Monday */
export function weekdayShort(): string[] {
  const fmt = new Intl.DateTimeFormat(localeTag(), { weekday: 'short', timeZone: 'UTC' })
  // 2024-01-01 is a Monday
  return Array.from({ length: 7 }, (_, d) => fmt.format(Date.UTC(2024, 0, 1 + d)))
}

const ARCADE_TITLES: Record<string, () => string> = {
  arkade: () => t('games.titles.arkade'),
  arkade2: () => t('games.titles.arkanoid'),
}

/** Game name for charts: game exercises — from the definitions, arcade games — from the dictionary */
export function gameTitle(game: Pick<StatsGame, 'gameId' | 'kind'>): string {
  if (game.kind === 'exercise') {
    const def = EXERCISES[game.gameId as ExerciseId]
    if (def) {
      // several exercises may share the same game ("Code Lock") — then the exercise name is shown
      const shared = Object.values(EXERCISES).filter((e) => e.gameTitle === def.gameTitle).length > 1
      return shared ? def.title : def.gameTitle
    }
  }
  return ARCADE_TITLES[game.gameId]?.() ?? game.gameId
}

/** Local calendar day as YYYY-MM-DD, `shift` days from today */
export function localDay(shift = 0): string {
  const d = new Date()
  d.setDate(d.getDate() + shift)
  return d.toLocaleDateString('sv')
}

/** Browser time zone for grouping by day */
export function browserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}
