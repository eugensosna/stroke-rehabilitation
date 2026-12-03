export type UserRole = 'ADMIN' | 'PATIENT' | 'SPECIALIST'

/**
 * Claims of the access token; null — a guest. The signature is not checked here: the role only selects the menu and
 * the pages, the rights are checked by the server on every request.
 */
function claims(): { sub?: string; role?: UserRole } | null {
  try {
    const payload = sessionStorage.getItem('token')?.split('.')[1]
    return payload ? JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) : null
  } catch {
    return null
  }
}

/** Role of the signed-in user */
export const currentRole = (): UserRole | null => claims()?.role ?? null

/** Email of the signed-in user */
export const currentEmail = (): string | null => claims()?.sub ?? null
