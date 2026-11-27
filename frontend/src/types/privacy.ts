// Права суб'єкта даних (GDPR). Контракт — docs/api-privacy.md.

export interface PrivacyStatus {
  privacyAcceptedAt: string | null
  privacyPolicyVersion: string | null
  currentPolicyVersion: string
  consentUpToDate: boolean
  deletionRequestedAt: string | null
  deletionScheduledAt: string | null
  deletionGraceDays: number
  inactiveUserDays: number
  inactiveAction: 'ANONYMIZE' | 'DELETE'
}

export type ExportFormat = 'json' | 'csv'
