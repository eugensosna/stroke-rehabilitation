import type { AuthResponse, LoginCredentials, RegisterRequest } from '../types'
import { api } from './api'

export const AuthService = {
  async login(credentials: LoginCredentials): Promise<AuthResponse> {
    const response = await api.post<AuthResponse>('/auth/login', credentials)
    return response.data
  },

  /** acceptPrivacy обов'язковий лише для першого входу (створення акаунта); інакше бекенд поверне 428 */
  async loginWithGoogle(credential: string, acceptPrivacy = false): Promise<AuthResponse> {
    const response = await api.post<AuthResponse>('/auth/google', { credential, acceptPrivacy })
    return response.data
  },

  async register(request: RegisterRequest): Promise<AuthResponse> {
    const response = await api.post<AuthResponse>('/auth/register', request)
    return response.data
  },

  async refreshToken(refreshToken: string): Promise<AuthResponse> {
    const response = await api.post<AuthResponse>('/auth/refreshToken', { refreshToken })
    return response.data
  },
}
