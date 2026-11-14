// Валідація форми профілю — ті самі правила, що й на бекенді (ProfileUpdateRequest).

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
    errors.name = `Нікнейм має містити від ${NAME_MIN} до ${NAME_MAX} символів`
  } else if (!NAME_PATTERN.test(name)) {
    errors.name = 'Нікнейм може містити лише літери, цифри, пробіл і символи _ . -'
  }
  const fullName = v.fullName.trim()
  if (fullName.length < FULL_NAME_MIN || fullName.length > FULL_NAME_MAX) {
    errors.fullName = `Ім'я має містити від ${FULL_NAME_MIN} до ${FULL_NAME_MAX} символів`
  }
  if (v.bio.trim().length > BIO_MAX) {
    errors.bio = `Інформація про себе — не більше ${BIO_MAX} символів`
  }
  return errors
}
