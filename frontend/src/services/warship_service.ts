// Warship page and donation receipts. Contract — docs/api-profile.md.
import { api } from './api'
import { browserTimezone } from '@/utils/profileFormat'
import type { AdminDonationProof, ProofFile, ProofInfo, ProofUpload, WarshipConfig, WarshipStatus } from '@/types/warship'

/** Receipt file limit, must match ProofUploadRequest.MAX_FILE_BYTES in the backend */
export const PROOF_MAX_BYTES = 2 * 1024 * 1024
export const PROOF_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']

export const WarshipService = {
  /** Whether the page is switched on on the server; public, no sign-in needed */
  async config(): Promise<WarshipConfig> {
    return (await api.get<WarshipConfig>('/public/warship')).data
  },

  async status(): Promise<WarshipStatus> {
    return (await api.get<WarshipStatus>('/user/warship', { params: { tz: browserTimezone() } })).data
  },

  async markShown(): Promise<void> {
    await api.post('/user/warship/shown')
  },

  async submitProof(upload: ProofUpload): Promise<ProofInfo> {
    // a 2 MB file is ~2.7 MB as base64 — allow more time than the default 10 s
    return (await api.post<ProofInfo>('/user/warship/proof', upload, { timeout: 60_000 })).data
  },
}

/** Donation receipts for the administrator */
export const AdminWarshipService = {
  async pending(): Promise<AdminDonationProof[]> {
    return (await api.get<AdminDonationProof[]>('/users/donation-proofs')).data
  },

  async file(userId: number): Promise<ProofFile> {
    return (await api.get<ProofFile>(`/users/donation-proofs/${userId}/file`, { timeout: 60_000 })).data
  },

  async approve(userId: number): Promise<void> {
    await api.post(`/users/donation-proofs/${userId}/approve`)
  },

  async reject(userId: number): Promise<void> {
    await api.post(`/users/donation-proofs/${userId}/reject`)
  },

  async setExempt(userId: number, exempt: boolean): Promise<void> {
    await api.put(`/users/${userId}/warship-exempt`, { exempt })
  },
}
