export type UserRole = 'ADMIN' | 'PATIENT' | 'SPECIALIST'

/**
 * Role of the signed-in user from the access token; null — a guest. The signature is not checked here: the role
 * only selects the menu and the pages, the rights are checked by the server on every request.
 */
export function currentRole(): UserRole | null {
  try {
    const payload = sessionStorage.getItem('token')?.split('.')[1]
    if (!payload) return null
    const claims = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as {
      role?: UserRole
    }
    return claims.role ?? null
  } catch {
    return null
  }
}
