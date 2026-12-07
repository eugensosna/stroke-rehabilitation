import type { UserRole } from '@/utils/role'

export interface userInfo {
  fullName: string
  name: string
  email: string
  id: number
}

/** Account in the administrator's list */
export interface AdminUser {
  id: number
  fullName: string
  email: string
  role: UserRole
  registeredAt: string
  lastLoginAt: string | null
  /** Plays without the Warship page (donation accepted by an administrator) */
  warshipExempt: boolean
}

export interface NewUser {
  fullName: string
  email: string
  password: string
  role: UserRole
}

export interface userAddressInfo {
  postalCode: string
  city: string
  country: string
}
