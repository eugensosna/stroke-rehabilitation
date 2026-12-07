// Warship page and donation receipts. Contract — docs/api-profile.md.

export type DonationProofStatus = 'PENDING' | 'APPROVED' | 'REJECTED'

/** Receipt as the user sees it (the file is not returned) */
export interface ProofInfo {
  status: DonationProofStatus
  fileName: string
  comment: string | null
  submittedAt: string
  decidedAt: string | null
}

export interface WarshipStatus {
  /** An administrator accepted a donation: never show the Warship page */
  exempt: boolean
  /** The page has not been shown yet today */
  showToday: boolean
  proof: ProofInfo | null
}

export interface ProofUpload {
  fileName: string
  /** data:image/jpeg|png|webp or data:application/pdf, base64 */
  dataUrl: string
  comment?: string
}

/** Receipt in the administrator's review list */
export interface AdminDonationProof {
  userId: number
  fullName: string
  email: string
  status: DonationProofStatus
  fileName: string
  contentType: string
  comment: string | null
  submittedAt: string
}

export interface ProofFile {
  fileName: string
  contentType: string
  dataUrl: string
}
