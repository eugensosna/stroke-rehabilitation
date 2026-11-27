// Consent to cookies and similar technologies (GDPR Art. 7, ePrivacy Art. 5(3)).
// Optional trackers (analytics, marketing) are not loaded until the user has explicitly consented;
// the decision can be changed or withdrawn at any time — then the trackers are disabled and their cookies deleted.
import { computed, readonly, ref } from 'vue'
import { COOKIE_CONSENT_VERSION, CONSENT_MAX_AGE_DAYS } from '@/config/privacy'

export type ConsentCategory = 'necessary' | 'analytics' | 'marketing'
export type OptionalCategory = Exclude<ConsentCategory, 'necessary'>

export interface ConsentRecord {
  version: number
  decidedAt: string
  categories: Record<ConsentCategory, boolean>
}

export const CONSENT_STORAGE_KEY = 'cookie-consent'

/** A tracker that is loaded only with consent for its category */
export interface TrackerDefinition {
  id: string
  category: OptionalCategory
  src: string
  attrs?: Record<string, string>
  /** Patterns of cookie names set by the tracker (deleted when consent is withdrawn) */
  cookies: RegExp[]
}

function envTracker(id: string, category: OptionalCategory, src: unknown, domain: unknown, cookies: RegExp[]) {
  if (typeof src !== 'string' || !src || src.startsWith('__')) return null
  const attrs: Record<string, string> = {}
  if (typeof domain === 'string' && domain && !domain.startsWith('__')) attrs['data-domain'] = domain
  return { id, category, src, attrs, cookies } satisfies TrackerDefinition
}

/**
 * Tracker registry. Empty by default: the app does not use analytics or advertising.
 * To connect one, set VITE_ANALYTICS_SCRIPT_URL (and VITE_ANALYTICS_DOMAIN if needed) or
 * VITE_MARKETING_SCRIPT_URL — the script will be loaded only after consent.
 */
export const TRACKERS: TrackerDefinition[] = [
  envTracker(
    'analytics',
    'analytics',
    import.meta.env.VITE_ANALYTICS_SCRIPT_URL,
    import.meta.env.VITE_ANALYTICS_DOMAIN,
    [/^_ga/, /^_gid$/, /^_gat/, /^_pk_/, /^_hj/, /^plausible/],
  ),
  envTracker('marketing', 'marketing', import.meta.env.VITE_MARKETING_SCRIPT_URL, null, [
    /^_fbp$/,
    /^_gcl/,
    /^IDE$/,
    /^test_cookie$/,
  ]),
].filter((t): t is NonNullable<typeof t> => t !== null)

function defaults(): Record<ConsentCategory, boolean> {
  // "privacy by default": everything optional is disabled
  return { necessary: true, analytics: false, marketing: false }
}

function readStored(): ConsentRecord | null {
  try {
    const raw = localStorage.getItem(CONSENT_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as ConsentRecord
    if (parsed.version !== COOKIE_CONSENT_VERSION) return null
    const age = Date.now() - new Date(parsed.decidedAt).getTime()
    if (!Number.isFinite(age) || age > CONSENT_MAX_AGE_DAYS * 86_400_000) return null
    return { ...parsed, categories: { ...defaults(), ...parsed.categories, necessary: true } }
  } catch {
    return null
  }
}

const record = ref<ConsentRecord | null>(readStored())
const preferencesOpen = ref(false)

/** Whether a category is allowed (before the user decides — only necessary) */
export function hasConsent(category: ConsentCategory): boolean {
  if (category === 'necessary') return true
  return record.value?.categories[category] === true
}

function loadTracker(t: TrackerDefinition) {
  if (document.querySelector(`script[data-tracker-id="${t.id}"]`)) return
  const script = document.createElement('script')
  script.src = t.src
  script.async = true
  script.dataset.trackerId = t.id
  script.dataset.consentCategory = t.category
  for (const [k, v] of Object.entries(t.attrs ?? {})) script.setAttribute(k, v)
  document.head.appendChild(script)
}

/** Delete cookies matching the patterns for the current domain and its parent domains */
export function deleteCookies(patterns: RegExp[]) {
  const names = document.cookie
    .split(';')
    .map((c) => c.split('=')[0]?.trim())
    .filter((n): n is string => !!n && patterns.some((p) => p.test(n)))
  const parts = location.hostname.split('.')
  const domains = [''].concat(parts.map((_, i) => parts.slice(i).join('.')).filter((d) => d.includes('.')))
  for (const name of names) {
    for (const domain of domains) {
      document.cookie = `${name}=; Max-Age=0; path=/${domain ? `; domain=${domain}` : ''}`
    }
  }
}

/**
 * Apply the current decision: load the allowed trackers; for withdrawn ones remove scripts and
 * cookies. Third-party code that has already run cannot be unloaded, so the page is reloaded
 * after a withdrawal.
 */
export function applyConsent(previous: ConsentRecord | null = null): boolean {
  let needsReload = false
  for (const t of TRACKERS) {
    if (hasConsent(t.category)) {
      loadTracker(t)
    } else {
      const loaded = document.querySelector(`script[data-tracker-id="${t.id}"]`)
      loaded?.remove()
      deleteCookies(t.cookies)
      if (loaded || previous?.categories[t.category]) needsReload = true
    }
  }
  listeners.forEach((fn) => fn())
  return needsReload
}

const listeners = new Set<() => void>()

/** Subscription to consent changes (for embedded content such as videos) */
export function onConsentChange(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function saveConsent(choice: Partial<Record<OptionalCategory, boolean>>) {
  const previous = record.value
  const next: ConsentRecord = {
    version: COOKIE_CONSENT_VERSION,
    decidedAt: new Date().toISOString(),
    categories: { ...defaults(), ...choice, necessary: true },
  }
  try {
    localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(next))
  } catch {
    // storage unavailable — the decision is valid until the end of the session
  }
  record.value = next
  preferencesOpen.value = false
  if (applyConsent(previous)) location.reload()
}

export const acceptAll = () => saveConsent({ analytics: true, marketing: true })
export const rejectOptional = () => saveConsent({ analytics: false, marketing: false })

/** Withdraw the decision completely: trackers are disabled, the banner appears again */
export function withdrawConsent() {
  const previous = record.value
  try {
    localStorage.removeItem(CONSENT_STORAGE_KEY)
  } catch {
    // ignore
  }
  record.value = null
  if (applyConsent(previous)) location.reload()
}

export function useConsent() {
  return {
    record: readonly(record),
    needsDecision: computed(() => record.value === null),
    preferencesOpen,
    openPreferences: () => (preferencesOpen.value = true),
    closePreferences: () => (preferencesOpen.value = false),
    hasConsent,
    saveConsent,
    acceptAll,
    rejectOptional,
    withdrawConsent,
    trackers: TRACKERS,
  }
}
