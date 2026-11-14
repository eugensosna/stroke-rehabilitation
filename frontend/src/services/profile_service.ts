// Профіль і статистика поточного користувача. Контракт — docs/api-profile.md.
import axios from 'axios'
import { api } from './api'
import type { ProfileUpdate, StatsPeriod, UserProfile, UserStats } from '@/types/profile'

export const ProfileService = {
  async getProfile(): Promise<UserProfile> {
    const response = await api.get<UserProfile>('/user/profile')
    return response.data
  },

  async updateProfile(update: ProfileUpdate): Promise<UserProfile> {
    // аватар може важити сотні кілобайт — даємо більше часу, ніж типові 10 с
    const response = await api.patch<UserProfile>('/user/profile', update, { timeout: 30_000 })
    return response.data
  },

  async getStats(period: StatsPeriod, tz: string): Promise<UserStats> {
    const response = await api.get<UserStats>('/user/stats', { params: { period, tz } })
    return response.data
  },
}

/** Зрозуміле повідомлення про помилку запиту (тіло error-handling-spring-boot-starter) */
export function apiErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    if (!error.response) return 'Немає зв’язку із сервером. Перевірте інтернет і спробуйте ще раз.'
    const data = error.response.data as { message?: string; fieldErrors?: { message?: string }[] } | undefined
    const field = data?.fieldErrors?.find((f) => f.message)?.message
    if (field) return field
    if (error.response.status === 409) return data?.message || 'Цей нікнейм уже зайнятий'
    if (error.response.status === 401) return 'Сеанс завершився. Увійдіть знову.'
    if (error.response.status < 500 && data?.message) return data.message
  }
  return fallback
}
