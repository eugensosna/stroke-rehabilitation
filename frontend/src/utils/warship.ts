// Warship page for browsers with Russian among their preferred languages.
// Guests see it after the result of their first repetition in every game; signed-in users at most once a
// day, and never after an administrator accepted their donation receipt.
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

/** Whether the Warship page is due now; a failed status request never blocks the game */
export async function warshipDue(): Promise<boolean> {
  if (!browserHasRussian()) return false
  if (!signedIn()) return true
  try {
    return (await WarshipService.status()).showToday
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
