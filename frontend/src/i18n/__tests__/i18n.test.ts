import { afterEach, describe, expect, it, vi } from 'vitest'
import { i18n, setLocale, SUPPORTED_LOCALES, t } from '@/i18n'
import de from '@/i18n/locales/de'
import en from '@/i18n/locales/en'
import uk from '@/i18n/locales/uk'

/** All paths to dictionary leaves: 'a.b.c' */
function leafKeys(obj: object, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    v !== null && typeof v === 'object' ? leafKeys(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  )
}

/** Values for all named parameters that occur in the messages */
const PARAMS = Object.fromEntries(
  ['n', 'x', 'y', 'h', 'm', 'date', 'v', 'link', 'health', 'version', 'steps', 'title', 's', 'total', 'successes',
    'attempts', 'level', 'time', 'pct', 'max', 'min', 'name', 'label', 'days', 'sessions', 'avg', 'months', 'speed',
    'growth', 'paddle', 'lives', 'walls', 'bricks', 'digit', 'key', 'analytics', 'marketing', 'src', 'email'].map((k) => [k, 'X']),
)

afterEach(() => setLocale('uk'))

describe('i18n', () => {
  it('усі мови мають однаковий набір ключів', () => {
    const deKeys = leafKeys(de).sort()
    expect(leafKeys(en).sort()).toEqual(deKeys)
    expect(leafKeys(uk).sort()).toEqual(deKeys)
  })

  it.each(SUPPORTED_LOCALES)('повідомлення %s компілюються і підставляють параметри', (locale) => {
    setLocale(locale)
    const warn = vi.spyOn(console, 'warn')
    const error = vi.spyOn(console, 'error')
    for (const key of leafKeys(de)) {
      const text = t(key, PARAMS, 2)
      expect(text, key).not.toBe(key)
      expect(text, key).not.toMatch(/[{}]/)
    }
    // vue-i18n reports message syntax errors via console
    expect(warn).not.toHaveBeenCalled()
    expect(error).not.toHaveBeenCalled()
    warn.mockRestore()
    error.mockRestore()
  })

  it('українська множина: 1 день, 2 дні, 5 днів, 11 днів, 21 день', () => {
    expect([1, 2, 5, 11, 21, 22, 0].map((n) => t('units.days', n))).toEqual([
      '1 день',
      '2 дні',
      '5 днів',
      '11 днів',
      '21 день',
      '22 дні',
      '0 днів',
    ])
  })

  it('англійська і німецька множина', () => {
    setLocale('en')
    expect([1, 2, 0].map((n) => t('units.days', n))).toEqual(['1 day', '2 days', '0 days'])
    setLocale('de')
    expect([1, 3].map((n) => t('units.sessions', n))).toEqual(['1 Sitzung', '3 Sitzungen'])
  })

  it('getter-и текстів стежать за мовою', async () => {
    const { EXERCISES, FINGER_NAMES } = await import('@/exercises/definitions')
    const { PLACEMENT_TEXTS } = await import('@/exercises/placement')
    expect(EXERCISES.pinch.gameTitle).toBe('Город')
    setLocale('de')
    expect(i18n.global.locale.value).toBe('de')
    expect(EXERCISES.pinch.gameTitle).toBe('Garten')
    expect(FINGER_NAMES[2]).toBe('Zeigefinger')
    expect(PLACEMENT_TEXTS.ok).toBe('Die Hand ist gut positioniert')
  })
})
