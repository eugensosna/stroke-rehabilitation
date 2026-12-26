// Warship page for browsers with Russian among their preferred languages.
// Guests see it after the result of their first repetition in every game; signed-in users at most once a
// day, and never after an administrator accepted their donation receipt. The server can switch it off for
// everybody (STROKE_WARSHIP_ENABLED=false).
import { hasToken, useMocks } from '@/services/mock_adapter'
import { WarshipService } from '@/services/warship_service'

/** How long the result of the first repetition stays on screen before the Warship page opens, ms */
export const WARSHIP_REDIRECT_DELAY_MS = 3000

/** The browser lists Russian among its preferred languages */
export function browserHasRussian(): boolean {
  if (typeof navigator === 'undefined') return false
  const langs = navigator.languages?.length ? navigator.languages : [navigator.language]
  return langs.some((l) => l?.toLowerCase().split(/[-_]/)[0] === 'ru')
}

const signedIn = () => !useMocks && hasToken()

/** The server setting, asked once per page load */
let enabledRequest: Promise<boolean> | null = null

/** Whether the server has the Warship page switched on; a failed request counts as off */
export function warshipEnabled(): Promise<boolean> {
  enabledRequest ??= WarshipService.config()
    .then((c) => c.enabled !== false)
    .catch(() => {
      enabledRequest = null // ask again next time
      return false
    })
  return enabledRequest
}

/** For tests: forget the cached server setting */
export function resetWarshipConfig(): void {
  enabledRequest = null
}

/** Whether the Warship page is due now; a failed request never blocks the game */
export async function warshipDue(): Promise<boolean> {
  if (!browserHasRussian()) return false
  if (!signedIn()) return warshipEnabled()
  try {
    const status = await WarshipService.status()
    return status.enabled !== false && status.showToday
  } catch {
    return false
  }
}

/** Replaces the current page with the Warship page; for a signed-in user it counts as today's showing */
export function redirectToWarship(): void {
  if (signedIn()) WarshipService.markShown().catch(() => undefined)
  // loaded lazily: the router itself imports this module
  void import('@/router').then(({ default: router }) => router.replace({ name: 'Warship' }))
}
