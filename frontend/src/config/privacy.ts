// Legal text and consent settings (GDPR). Fill in the controller details before publishing.

/** Privacy Policy version; must match stroke.privacy.policy-version in the backend */
export const PRIVACY_POLICY_VERSION = '1.0'
export const PRIVACY_POLICY_UPDATED = '27.11.2026'

/**
 * Version of the cookie category set. Increase it when adding a new tracker or changing a processing purpose —
 * users will be asked for consent again.
 */
export const COOKIE_CONSENT_VERSION = 1
export const COOKIE_POLICY_UPDATED = '27.11.2026'

/** Ask for consent again at least once every 12 months */
export const CONSENT_MAX_AGE_DAYS = 365

/** Data controller details — REPLACE with real ones */
export const CONTROLLER = {
  name: 'Yevhen Sosna',
  address: '46045, Oberhausen, Germany, Friedrich-Karl-Straße 27',
  email: 'yevhen.sosna@gmail.com',
  dpo: '',
  /** Name of the supervisory authority (without explanations — the policy text adds them in the UI language) */
  supervisoryAuthority:
    'Landesbeauftragte für Datenschutz und Informationsfreiheit Nordrhein-Westfalen (LDI NRW), Düsseldorf, www.ldi.nrw.de',

}

/** Retention periods (must match stroke.privacy.* in the backend) */
export const RETENTION = {
  deletionGraceDays: 14,
  inactiveUserDays: 730,
  expiredTokensDays: 7,
}
