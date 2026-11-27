/**
 * Локалізація інтерфейсу (vue-i18n, Composition API).
 * Мови: українська (основна), англійська, німецька. Вибір зберігається в localStorage.
 */
import { createI18n } from 'vue-i18n'
import { watch } from 'vue'
import uk from './locales/uk'
import en from './locales/en'
import de from './locales/de'

export const SUPPORTED_LOCALES = ['uk', 'en', 'de'] as const
export type AppLocale = (typeof SUPPORTED_LOCALES)[number]

export const LOCALE_NAMES: Record<AppLocale, string> = {
  uk: 'Українська',
  en: 'English',
  de: 'Deutsch',
}

/** BCP-47 теги для Intl / toLocaleString */
export const LOCALE_TAGS: Record<AppLocale, string> = {
  uk: 'uk-UA',
  en: 'en-GB',
  de: 'de-DE',
}

const STORAGE_KEY = 'app.locale'

function isSupported(v: unknown): v is AppLocale {
  return typeof v === 'string' && (SUPPORTED_LOCALES as readonly string[]).includes(v)
}

function initialLocale(): AppLocale {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (isSupported(saved)) return saved
  } catch {
    /* сховище недоступне */
  }
  if (typeof navigator !== 'undefined') {
    for (const lang of navigator.languages ?? [navigator.language]) {
      const base = lang?.slice(0, 2).toLowerCase()
      if (isSupported(base)) return base
    }
  }
  return 'uk'
}

/** Українська множина: 0 — одна (1, 21…), 1 — кілька (2–4, 22–24…), 2 — багато */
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
  fallbackLocale: 'uk',
  messages: { uk, en, de },
  pluralRules: { uk: ukPlural },
  missingWarn: import.meta.env.DEV,
  fallbackWarn: false,
})

/** Переклад поза компонентами (сервіси, ігри, ts-модулі). Реактивний, якщо викликається під час рендеру. */
export const t = i18n.global.t

export function currentLocale(): AppLocale {
  return i18n.global.locale.value as AppLocale
}

/** BCP-47 тег поточної мови для форматування дат і чисел */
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
      /* сховище недоступне */
    }
    if (typeof document !== 'undefined') document.documentElement.lang = locale
  },
  { immediate: true },
)

/**
 * Словник «ключ → текст» з getter-ами: текст береться з `${prefix}.${key}` під час звернення,
 * тож змінюється разом з мовою і лишається реактивним у шаблонах.
 */
export function localizedRecord<K extends string | number>(keys: readonly K[], prefix: string): Record<K, string> {
  const props: PropertyDescriptorMap = {}
  for (const k of keys) props[k] = { get: () => t(`${prefix}.${k}`), enumerable: true }
  return Object.defineProperties({}, props) as Record<K, string>
}
