// Data subject rights: consent status, data export, account deletion request. Contract — docs/api-privacy.md.
import { isAxiosError } from 'axios'
import { api } from './api'
import { GUEST_KEY } from './mock_adapter'
import { CONSENT_STORAGE_KEY } from './consent'
import type { ExportFormat, PrivacyStatus } from '@/types/privacy'

/** localStorage keys the app creates in the browser (see the Cookie Policy) */
export const LOCAL_DATA_KEYS = [GUEST_KEY, 'mock-api', 'mock-profile', 'theme', 'exerciseSoundOn', 'arkanoid.settings']

function filenameFrom(disposition: unknown, fallback: string): string {
  const match = typeof disposition === 'string' ? /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition) : null
  return match?.[1] ? decodeURIComponent(match[1]) : fallback
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** The server does not store training results until the user has given consent */
export const isConsentRequired = (error: unknown): boolean => isAxiosError(error) && error.response?.status === 428

export const PrivacyService = {
  async getStatus(): Promise<PrivacyStatus> {
    return (await api.get<PrivacyStatus>('/user/me/privacy')).data
  },

  async acceptPolicy(): Promise<PrivacyStatus> {
    return (await api.post<PrivacyStatus>('/user/me/privacy/consent')).data
  },

  /** Download a file with all data: JSON or a ZIP archive with CSV */
  async exportData(format: ExportFormat): Promise<void> {
    const response = await api.get<Blob>('/user/me/export', {
      params: { format },
      responseType: 'blob',
      timeout: 60_000,
    })
    const fallback = format === 'json' ? 'my-data.json' : 'my-data-csv.zip'
    saveBlob(response.data, filenameFrom(response.headers['content-disposition'], fallback))
  },

  /** @returns the status with the deletion date or null if the account was deleted immediately */
  async requestDeletion(password: string | null): Promise<PrivacyStatus | null> {
    const response = await api.post<PrivacyStatus | ''>('/user/me/deletion-request', { password, confirm: true })
    return response.status === 204 || !response.data ? null : response.data
  },

  async cancelDeletion(): Promise<PrivacyStatus> {
    return (await api.delete<PrivacyStatus>('/user/me/deletion-request')).data
  },

  /** Delete the app data from this browser (guest results, settings, cookie decision) */
  clearLocalData(): void {
    for (const key of [...LOCAL_DATA_KEYS, CONSENT_STORAGE_KEY]) {
      try {
        localStorage.removeItem(key)
      } catch {
        // storage unavailable
      }
    }
  },
}
