// Валідація форми профілю — ті самі правила, що й на бекенді (ProfileUpdateRequest).
import { t } from '@/i18n'

export const NAME_MIN = 3
export const NAME_MAX = 30
export const FULL_NAME_MIN = 2
export const FULL_NAME_MAX = 100
export const BIO_MAX = 300
const NAME_PATTERN = /^[\p{L}\p{N}_. -]+$/u

export interface ProfileFormValues {
  name: string
  fullName: string
  bio: string
}

export type ProfileFormErrors = Partial<Record<keyof ProfileFormValues, string>>

export function validateProfileForm(v: ProfileFormValues): ProfileFormErrors {
  const errors: ProfileFormErrors = {}
  const name = v.name.trim()
  if (name.length < NAME_MIN || name.length > NAME_MAX) {
    errors.name = t('profile.validation.nameLength', { min: NAME_MIN, max: NAME_MAX })
  } else if (!NAME_PATTERN.test(name)) {
    errors.name = t('profile.validation.namePattern')
  }
  const fullName = v.fullName.trim()
  if (fullName.length < FULL_NAME_MIN || fullName.length > FULL_NAME_MAX) {
    errors.fullName = t('profile.validation.fullNameLength', { min: FULL_NAME_MIN, max: FULL_NAME_MAX })
  }
  if (v.bio.trim().length > BIO_MAX) {
    errors.bio = t('profile.validation.bioLength', { max: BIO_MAX })
  }
  return errors
}
