// Profile and statistics of the current user. Contract — docs/api-profile.md.
import axios from 'axios'
import { api } from './api'
import { t } from '@/i18n'
import type { ProfileUpdate, StatsPeriod, UserProfile, UserStats } from '@/types/profile'

export const ProfileService = {
  async getProfile(): Promise<UserProfile> {
    const response = await api.get<UserProfile>('/user/profile')
    return response.data
  },

  async updateProfile(update: ProfileUpdate): Promise<UserProfile> {
    // the avatar may weigh hundreds of kilobytes — allow more time than the default 10 s
    const response = await api.patch<UserProfile>('/user/profile', update, { timeout: 30_000 })
    return response.data
  },

  async getStats(period: StatsPeriod, tz: string): Promise<UserStats> {
    const response = await api.get<UserStats>('/user/stats', { params: { period, tz } })
    return response.data
  },
}

/** Human-readable message for a request error (error-handling-spring-boot-starter body) */
export function apiErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    if (!error.response) return t('errors.network')
    const data = error.response.data as { message?: string; fieldErrors?: { message?: string }[] } | undefined
    const field = data?.fieldErrors?.find((f) => f.message)?.message
    if (field) return field
    if (error.response.status === 409) return data?.message || t('errors.nameTaken')
    if (error.response.status === 401) return t('errors.sessionExpired')
    if (error.response.status < 500 && data?.message) return data.message
  }
  return fallback
}
