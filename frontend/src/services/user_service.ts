import { api } from './api'
import type { UserRole } from '@/utils/role'
import type { AdminUser, NewUser, userInfo } from '@/types/user'

export const UserDetailService = {
  async profile(): Promise<userInfo | undefined> {
    let result = undefined
    const response = await api.get<userInfo>('/users/profile')
    if (response.data) {
      result = response.data
    }
    return result
  },
}

/** Accounts (role ADMIN) */
export const AdminUserService = {
  async list(): Promise<AdminUser[]> {
    return (await api.get<AdminUser[]>('/users')).data
  },

  async create(user: NewUser): Promise<AdminUser> {
    return (await api.post<AdminUser>('/users', user)).data
  },

  async setRole(id: number, role: UserRole): Promise<void> {
    await api.put(`/users/${id}/role`, { role })
  },
}
