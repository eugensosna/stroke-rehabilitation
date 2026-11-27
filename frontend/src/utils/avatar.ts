// Аватар користувача: готові пресети (емодзі на кольоровому тлі) або завантажене зображення,
// яке перед відправленням обрізається до квадрата і зменшується до 256 × 256.
import { t } from '@/i18n'

export interface AvatarPreset {
  id: string
  emoji: string
  label: string
  /** Колір тла */
  bg: string
}

/** Пресет з назвою мовою інтерфейсу */
function preset(id: string, emoji: string, bg: string): AvatarPreset {
  return {
    id,
    emoji,
    bg,
    get label() {
      return t(`profile.avatar.presets.${id}`)
    },
  }
}

/** id збігаються з ProfileService.AVATAR_PRESETS на бекенді */
export const AVATAR_PRESETS: AvatarPreset[] = [
  preset('fox', '🦊', '#fed7aa'),
  preset('owl', '🦉', '#e9d5ff'),
  preset('cat', '🐱', '#fef08a'),
  preset('bear', '🐻', '#fde68a'),
  preset('panda', '🐼', '#e5e7eb'),
  preset('rabbit', '🐰', '#fbcfe8'),
  preset('turtle', '🐢', '#bbf7d0'),
  preset('lion', '🦁', '#fcd34d'),
]

export type ParsedAvatar =
  | { type: 'preset'; preset: AvatarPreset }
  | { type: 'image'; url: string }
  | { type: 'none' }

export function parseAvatar(avatar: string | null | undefined): ParsedAvatar {
  if (avatar?.startsWith('preset:')) {
    const preset = AVATAR_PRESETS.find((p) => p.id === avatar.slice('preset:'.length))
    if (preset) return { type: 'preset', preset }
  }
  if (avatar && /^data:image\/(png|jpeg|webp);base64,/.test(avatar)) return { type: 'image', url: avatar }
  return { type: 'none' }
}

/** Ініціали для аватара без зображення */
export function initials(name: string | null | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  return parts
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('')
}

export const AVATAR_TYPES = ['image/png', 'image/jpeg', 'image/webp']
export const AVATAR_MAX_BYTES = 5 * 1024 * 1024
export const AVATAR_SIZE = 256
/** Найбільша довжина data URL, яку приймає бекенд */
export const AVATAR_MAX_DATA_URL = 400_000

/** Перевірка файлу до обробки; null — файл придатний */
export function validateAvatarFile(file: Pick<File, 'type' | 'size'>): string | null {
  if (!AVATAR_TYPES.includes(file.type)) return t('profile.avatar.errors.type')
  if (file.size > AVATAR_MAX_BYTES) return t('profile.avatar.errors.size')
  if (file.size === 0) return t('profile.avatar.errors.empty')
  return null
}

/** Квадратна вирізка з центру зображення: джерело (sx, sy, side) */
export function centerSquare(width: number, height: number): { sx: number; sy: number; side: number } {
  const side = Math.min(width, height)
  return { sx: (width - side) / 2, sy: (height - side) / 2, side }
}

/**
 * Обрізає зображення до квадрата і зменшує до 256 × 256. Повертає data URL (WebP, якщо браузер
 * його кодує, інакше JPEG).
 */
export async function resizeAvatar(file: File, size = AVATAR_SIZE): Promise<string> {
  const bitmap = await loadImage(file)
  const { sx, sy, side } = centerSquare(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error(t('profile.avatar.errors.canvas'))
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, size, size)
  if ('close' in bitmap) bitmap.close()
  let url = canvas.toDataURL('image/webp', 0.85)
  if (!url.startsWith('data:image/webp')) url = canvas.toDataURL('image/jpeg', 0.85)
  if (url.length > AVATAR_MAX_DATA_URL) url = canvas.toDataURL('image/jpeg', 0.7)
  if (url.length > AVATAR_MAX_DATA_URL) throw new Error(t('profile.avatar.errors.tooLarge'))
  return url
}

async function loadImage(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(file)
    } catch {
      throw new Error(t('profile.avatar.errors.read'))
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return img
  } catch {
    throw new Error(t('profile.avatar.errors.read'))
  } finally {
    URL.revokeObjectURL(url)
  }
}
