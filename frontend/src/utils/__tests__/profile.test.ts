import { describe, expect, it } from 'vitest'
import { AxiosError, AxiosHeaders } from 'axios'
import { formatPercent, formatPlayTime, gameTitle, plural } from '@/utils/profileFormat'
import { validateProfileForm } from '@/utils/profileValidation'
import { AVATAR_PRESETS, centerSquare, initials, parseAvatar, validateAvatarFile } from '@/utils/avatar'
import { aggregateStats, mockRank, mockSessions, streaks, type MockSession } from '@/mocks/profile'
import { apiErrorMessage } from '@/services/profile_service'

describe('форматування профілю', () => {
  it('час занять: години й хвилини', () => {
    expect(formatPlayTime(0)).toBe('0 хв')
    expect(formatPlayTime(35.4)).toBe('35 хв')
    expect(formatPlayTime(60)).toBe('1 год')
    expect(formatPlayTime(42 * 60 + 15)).toBe('42 год 15 хв')
    expect(formatPlayTime(-5)).toBe('0 хв')
  })

  it('українська множина', () => {
    const days = (n: number) => `${n} ${plural(n, 'день', 'дні', 'днів')}`
    expect([1, 2, 5, 11, 12, 21, 22, 25, 111].map(days)).toEqual([
      '1 день', '2 дні', '5 днів', '11 днів', '12 днів', '21 день', '22 дні', '25 днів', '111 днів',
    ])
  })

  it('відсоток і назви ігор', () => {
    expect(formatPercent(null)).toBe('—')
    expect(formatPercent(76.1)).toBe('76,1%')
    expect(gameTitle({ gameId: 'pinch', kind: 'exercise' })).toBe('Город')
    // "Code Lock" is shared by two exercises — the exercise name is shown
    expect(gameTitle({ gameId: 'keypad', kind: 'exercise' })).toBe('Вказування прямим пальцем')
    expect(gameTitle({ gameId: 'arkade', kind: 'arcade' })).toBe('Аркада')
    expect(gameTitle({ gameId: 'unknown', kind: 'arcade' })).toBe('unknown')
  })
})

describe('валідація форми профілю', () => {
  const ok = { name: 'olena_k', fullName: 'Олена Коваленко', bio: '' }

  it('правильні дані', () => {
    expect(validateProfileForm(ok)).toEqual({})
    expect(validateProfileForm({ ...ok, name: '  Оля 2.0-test ' })).toEqual({})
  })

  it('довжина й символи нікнейму', () => {
    expect(validateProfileForm({ ...ok, name: 'ab' }).name).toMatch(/від 3 до 30/)
    expect(validateProfileForm({ ...ok, name: 'a'.repeat(31) }).name).toMatch(/від 3 до 30/)
    expect(validateProfileForm({ ...ok, name: '<script>' }).name).toMatch(/лише літери/)
  })

  it("ім'я та bio", () => {
    expect(validateProfileForm({ ...ok, fullName: ' ' }).fullName).toBeDefined()
    expect(validateProfileForm({ ...ok, bio: 'x'.repeat(301) }).bio).toMatch(/300/)
    expect(validateProfileForm({ ...ok, bio: 'x'.repeat(300) }).bio).toBeUndefined()
  })
})

describe('аватар', () => {
  it('розбір рядка аватара', () => {
    expect(parseAvatar('preset:owl')).toEqual({ type: 'preset', preset: AVATAR_PRESETS.find((p) => p.id === 'owl') })
    expect(parseAvatar('preset:dragon')).toEqual({ type: 'none' })
    expect(parseAvatar('data:image/webp;base64,AAAA')).toEqual({ type: 'image', url: 'data:image/webp;base64,AAAA' })
    expect(parseAvatar('data:image/svg+xml;base64,AAAA')).toEqual({ type: 'none' })
    expect(parseAvatar('https://example.com/a.png')).toEqual({ type: 'none' })
    expect(parseAvatar(null)).toEqual({ type: 'none' })
  })

  it('перевірка файлу: формат і розмір', () => {
    expect(validateAvatarFile({ type: 'image/png', size: 1000 })).toBeNull()
    expect(validateAvatarFile({ type: 'image/gif', size: 1000 })).toMatch(/PNG, JPEG або WebP/)
    expect(validateAvatarFile({ type: 'image/jpeg', size: 6 * 1024 * 1024 })).toMatch(/5 МБ/)
    expect(validateAvatarFile({ type: 'image/webp', size: 0 })).toMatch(/порожній/)
  })

  it('квадрат з центру та ініціали', () => {
    expect(centerSquare(400, 300)).toEqual({ sx: 50, sy: 0, side: 300 })
    expect(centerSquare(300, 500)).toEqual({ sx: 0, sy: 100, side: 300 })
    expect(initials('Олена Коваленко')).toBe('ОК')
    expect(initials('  ')).toBe('?')
  })
})

describe('мокова статистика (як на бекенді)', () => {
  const today = new Date('2026-11-14T12:00:00Z')
  const s = (date: string, attempts = 10, successes = 8, minutes = 5): MockSession => ({
    gameId: 'keypad', kind: 'exercise', date, minutes, attempts, successes,
  })

  it('новачок: нулі за кожен день періоду і порожні ігри', () => {
    const stats = aggregateStats([], '7d', today)
    expect(stats.from).toBe('2026-11-08')
    expect(stats.daily).toHaveLength(7)
    expect(stats.totals.successRatePct).toBeNull()
    expect(stats.byGame).toEqual([])
    expect(aggregateStats([], 'all', today).daily).toHaveLength(1)
  })

  it('періоди, тиждень і успішність', () => {
    const sessions = [s('2026-11-14'), s('2026-11-13', 10, 5), s('2026-10-01', 4, 4)]
    const week = aggregateStats(sessions, '7d', today)
    expect(week.summary.sessions).toBe(2)
    expect(week.summary.successRatePct).toBe(65)
    expect(week.totals.sessions).toBe(3)
    expect(week.weekday[5]!.sessions).toBe(1) // Saturday
    expect(aggregateStats(sessions, '30d', today).daily).toHaveLength(30)
    expect(aggregateStats(sessions, 'all', today).from).toBe('2026-10-01')
  })

  it('серії днів поспіль', () => {
    const dates = new Set(['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-12', '2026-11-13'])
    expect(streaks(dates, today)).toEqual([2, 3]) // trained yesterday — the streak is alive
    expect(streaks(dates, new Date('2026-11-16T00:00:00Z'))).toEqual([0, 3])
  })

  it('генератор детермінований, рівні зростають', () => {
    expect(mockSessions(today)).toEqual(mockSessions(today))
    expect(mockSessions(today).length).toBeGreaterThan(50)
    expect(mockRank(0)).toMatchObject({ level: 1, nextLevelMin: 60, progressPct: 0 })
    expect(mockRank(180)).toMatchObject({ level: 2, progressPct: 50 })
    expect(mockRank(10_000)).toMatchObject({ level: 6, nextLevelMin: null, progressPct: 100 })
  })
})

describe('повідомлення про помилки API', () => {
  const err = (status: number, data: unknown) => {
    const e = new AxiosError('fail', String(status))
    e.response = { status, data, statusText: '', headers: {}, config: { headers: new AxiosHeaders() } }
    return e
  }

  it('помилка поля, конфлікт, мережа', () => {
    expect(apiErrorMessage(err(400, { fieldErrors: [{ message: 'Нікнейм закороткий' }] }), 'x')).toBe('Нікнейм закороткий')
    expect(apiErrorMessage(err(409, { message: 'Цей нікнейм уже зайнятий' }), 'x')).toBe('Цей нікнейм уже зайнятий')
    expect(apiErrorMessage(err(500, { message: 'NullPointerException' }), 'Не вдалося')).toBe('Не вдалося')
    expect(apiErrorMessage(new AxiosError('Network Error'), 'x')).toMatch(/Немає зв’язку/)
    expect(apiErrorMessage(new Error('boom'), 'fallback')).toBe('fallback')
  })
})
