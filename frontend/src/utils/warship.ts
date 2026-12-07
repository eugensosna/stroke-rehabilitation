/** How long the result of the first repetition stays on screen before the Warship page opens, ms */
export const WARSHIP_REDIRECT_DELAY_MS = 3000

/** The browser lists Russian among its preferred languages */
export function browserHasRussian(): boolean {
  if (typeof navigator === 'undefined') return false
  const langs = navigator.languages?.length ? navigator.languages : [navigator.language]
  return langs.some((l) => l?.toLowerCase().split(/[-_]/)[0] === 'ru')
}

/** Replaces the current page with the Warship page */
export function redirectToWarship(): void {
  // loaded lazily: the router itself imports this module
  void import('@/router').then(({ default: router }) => router.replace({ name: 'Warship' }))
}
