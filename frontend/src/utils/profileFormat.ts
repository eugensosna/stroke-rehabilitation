// Форматування даних профілю для показу українською.
import { EXERCISES } from '@/exercises/definitions'
import type { ExerciseId } from '@/types/exercise'
import type { StatsGame } from '@/types/profile'

/** Українська множина: 1 день, 2 дні, 5 днів */
export function plural(n: number, one: string, few: string, many: string): string {
  const abs = Math.abs(n) % 100
  const last = abs % 10
  if (abs > 10 && abs < 20) return many
  if (last === 1) return one
  if (last >= 2 && last <= 4) return few
  return many
}

/** Хвилини → «42 год 15 хв», «35 хв», «0 хв» */
export function formatPlayTime(minutes: number): string {
  const total = Math.max(0, Math.round(minutes))
  const h = Math.floor(total / 60)
  const m = total % 60
  if (h === 0) return `${m} хв`
  return m === 0 ? `${h} год` : `${h} год ${m} хв`
}

/** Коротко для осей графіків: «45 хв», «1,5 год» */
export function formatMinutesShort(minutes: number): string {
  if (minutes < 60) return `${Math.round(minutes)} хв`
  return `${(minutes / 60).toLocaleString('uk-UA', { maximumFractionDigits: 1 })} год`
}

export function formatDate(iso: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('uk-UA', { day: 'numeric', month: 'long', year: 'numeric' })
}

export function formatPercent(v: number | null): string {
  return v === null ? '—' : `${v.toLocaleString('uk-UA', { maximumFractionDigits: 1 })}%`
}

export const WEEKDAY_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд']

const ARCADE_TITLES: Record<string, string> = {
  arkade: 'Аркада',
  arkade2: 'Арканоїд',
}

/** Назва гри для графіків: ігрові вправи — з визначень, аркадні — зі словника */
export function gameTitle(game: Pick<StatsGame, 'gameId' | 'kind'>): string {
  if (game.kind === 'exercise') {
    const def = EXERCISES[game.gameId as ExerciseId]
    if (def) {
      // кілька вправ можуть мати ту саму гру («Кодовий замок») — тоді показуємо назву вправи
      const shared = Object.values(EXERCISES).filter((e) => e.gameTitle === def.gameTitle).length > 1
      return shared ? def.title : def.gameTitle
    }
  }
  return ARCADE_TITLES[game.gameId] ?? game.gameId
}

/** Часовий пояс браузера для групування за днями */
export function browserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}
