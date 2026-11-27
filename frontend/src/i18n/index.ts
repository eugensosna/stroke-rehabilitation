/**
 * UI localisation (vue-i18n, Composition API).
 * Languages: German (default), English, Ukrainian. The choice is stored in localStorage.
 */
import { createI18n } from 'vue-i18n'
import { watch } from 'vue'
import uk from './locales/uk'
import en from './locales/en'
import de from './locales/de'

export const SUPPORTED_LOCALES = ['de', 'en', 'uk'] as const
export type AppLocale = (typeof SUPPORTED_LOCALES)[number]

export const LOCALE_NAMES: Record<AppLocale, string> = {
  de: 'Deutsch',
  en: 'English',
  uk: 'Українська',
}

/** BCP-47 tags for Intl / toLocaleString */
export const LOCALE_TAGS: Record<AppLocale, string> = {
  de: 'de-DE',
  en: 'en-GB',
  uk: 'uk-UA',
}

const STORAGE_KEY = 'app.locale'

/** Default language and fallback for missing translations */
export const DEFAULT_LOCALE: AppLocale = 'de'

function isSupported(v: unknown): v is AppLocale {
  return typeof v === 'string' && (SUPPORTED_LOCALES as readonly string[]).includes(v)
}

function initialLocale(): AppLocale {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (isSupported(saved)) return saved
  } catch {
    /* storage unavailable */
  }
  if (typeof navigator !== 'undefined') {
    for (const lang of navigator.languages ?? [navigator.language]) {
      const base = lang?.slice(0, 2).toLowerCase()
      if (isSupported(base)) return base
    }
  }
  return DEFAULT_LOCALE
}

/** Ukrainian plurals: 0 — one (1, 21…), 1 — few (2–4, 22–24…), 2 — many */
function ukPlural(choice: number, choicesLength: number): number {
  const n = Math.abs(choice)
  if (choicesLength < 3) return n === 1 ? 0 : 1
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) return 0
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 1
  return 2
}

export const i18n = createI18n({
  legacy: false,
  globalInjection: true,
  locale: initialLocale(),
  fallbackLocale: DEFAULT_LOCALE,
  messages: { de, en, uk },
  pluralRules: { uk: ukPlural },
  missingWarn: import.meta.env.DEV,
  fallbackWarn: false,
})

/** Translation outside components (services, games, ts modules). Reactive when called during render. */
export const t = i18n.global.t

export function currentLocale(): AppLocale {
  return i18n.global.locale.value as AppLocale
}

/** BCP-47 tag of the current language for formatting dates and numbers */
export function localeTag(): string {
  return LOCALE_TAGS[currentLocale()]
}

export function setLocale(locale: AppLocale): void {
  i18n.global.locale.value = locale
}

watch(
  () => i18n.global.locale.value,
  (locale) => {
    try {
      localStorage.setItem(STORAGE_KEY, locale)
    } catch {
      /* storage unavailable */
    }
    if (typeof document !== 'undefined') document.documentElement.lang = locale
  },
  { immediate: true },
)

/**
 * A "key → text" dictionary with getters: the text is taken from `${prefix}.${key}` on access,
 * so it changes with the language and stays reactive in templates.
 */
export function localizedRecord<K extends string | number>(keys: readonly K[], prefix: string): Record<K, string> {
  const props: PropertyDescriptorMap = {}
  for (const k of keys) props[k] = { get: () => t(`${prefix}.${k}`), enumerable: true }
  return Object.defineProperties({}, props) as Record<K, string>
}
