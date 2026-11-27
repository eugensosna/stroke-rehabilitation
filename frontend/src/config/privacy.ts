// Налаштування юридичних текстів і згоди (GDPR). Реквізити — заповніть перед публікацією.

/** Версія Політики конфіденційності; має збігатися з stroke.privacy.policy-version на бекенді */
export const PRIVACY_POLICY_VERSION = '1.0'
export const PRIVACY_POLICY_UPDATED = '27.11.2026'

/**
 * Версія набору категорій cookies. Збільшіть, коли додаєте новий трекер або змінюєте мету обробки —
 * користувачів буде запитано про згоду повторно.
 */
export const COOKIE_CONSENT_VERSION = 1
export const COOKIE_POLICY_UPDATED = '27.11.2026'

/** Повторно запитувати згоду не рідше ніж раз на 12 місяців */
export const CONSENT_MAX_AGE_DAYS = 365

/** Реквізити контролера даних — ЗАМІНІТЬ на реальні */
export const CONTROLLER = {
  name: 'Yevhen Sosna',
  address: '46045, Oberhausen, Germany, Friedrich-Karl-Straße 27',
  email: 'yevhen.sosna@gmail.com',
  dpo: '',
  /** Назва наглядового органу (без пояснень — їх додає текст політики мовою інтерфейсу) */
  supervisoryAuthority:
    'Landesbeauftragte für Datenschutz und Informationsfreiheit Nordrhein-Westfalen (LDI NRW), Düsseldorf, www.ldi.nrw.de',

}

/** Строки зберігання (мають відповідати stroke.privacy.* на бекенді) */
export const RETENTION = {
  deletionGraceDays: 14,
  inactiveUserDays: 730,
  expiredTokensDays: 7,
}
