import type { AuthResponse, LoginCredentials, RegisterRequest } from '../types'
import { api } from './api'

export const AuthService = {
  async login(credentials: LoginCredentials): Promise<AuthResponse> {
    const response = await api.post<AuthResponse>('/auth/login', credentials)
    return response.data
  },

  /** acceptPrivacy is required only for the first sign-in (account creation); otherwise the backend returns 428 */
  async loginWithGoogle(credential: string, acceptPrivacy = false): Promise<AuthResponse> {
    const response = await api.post<AuthResponse>('/auth/google', { credential, acceptPrivacy })
    return response.data
  },

  async register(request: RegisterRequest): Promise<AuthResponse> {
    const response = await api.post<AuthResponse>('/auth/register', request)
    return response.data
  },

  /** currentPassword is null only for the first password of a Google account. Returns new tokens: the old refresh tokens are revoked */
  async changePassword(currentPassword: string | null, newPassword: string): Promise<AuthResponse> {
    const response = await api.put<AuthResponse>('/user/me/password', { currentPassword, newPassword })
    return response.data
  },

  async refreshToken(refreshToken: string): Promise<AuthResponse> {
    const response = await api.post<AuthResponse>('/auth/refreshToken', { refreshToken })
    return response.data
  },
}
