import { beforeEach, describe, expect, it, vi } from 'vitest'

// мінімальні заглушки браузерних API (тести працюють у середовищі node)
function setupBrowser(stored: Record<string, string> = {}) {
  const storage = new Map(Object.entries(stored))
  const scripts: { dataset: Record<string, string>; src: string; remove: () => void }[] = []
  const cookies = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => storage.set(k, v),
    removeItem: (k: string) => storage.delete(k),
  })
  vi.stubGlobal('location', { hostname: 'app.example.com', reload: vi.fn() })
  vi.stubGlobal('document', {
    get cookie() {
      return [...cookies].map(([k, v]) => `${k}=${v}`).join('; ')
    },
    set cookie(value: string) {
      const [pair] = value.split(';')
      const [name, val] = pair!.split('=')
      if (/Max-Age=0/.test(value)) cookies.delete(name!.trim())
      else cookies.set(name!.trim(), val ?? '')
    },
    createElement: () => {
      const el = {
        dataset: {} as Record<string, string>,
        src: '',
        async: false,
        setAttribute: vi.fn(),
        remove: () => scripts.splice(scripts.indexOf(el), 1),
      }
      return el
    },
    head: { appendChild: (el: (typeof scripts)[number]) => scripts.push(el) },
    querySelector: (sel: string) => {
      const id = /data-tracker-id="([^"]+)"/.exec(sel)?.[1]
      return scripts.find((s) => s.dataset.trackerId === id) ?? null
    },
  })
  return { storage, scripts, cookies }
}

async function loadModule() {
  vi.resetModules()
  return import('../consent')
}

describe('cookie consent', () => {
  beforeEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    vi.stubEnv('VITE_ANALYTICS_SCRIPT_URL', 'https://analytics.example.com/script.js')
  })

  it('requires a decision and blocks optional categories by default', async () => {
    const { scripts } = setupBrowser()
    const consent = await loadModule()
    expect(consent.useConsent().needsDecision.value).toBe(true)
    expect(consent.hasConsent('necessary')).toBe(true)
    expect(consent.hasConsent('analytics')).toBe(false)
    expect(consent.hasConsent('marketing')).toBe(false)
    consent.applyConsent()
    expect(scripts).toHaveLength(0)
  })

  it('loads analytics only after explicit consent and persists the choice', async () => {
    const { scripts, storage } = setupBrowser()
    const consent = await loadModule()
    consent.saveConsent({ analytics: true })
    expect(scripts.map((s) => s.dataset.trackerId)).toEqual(['analytics'])
    const saved = JSON.parse(storage.get(consent.CONSENT_STORAGE_KEY)!)
    expect(saved.categories).toEqual({ necessary: true, analytics: true, marketing: false })
    expect(consent.useConsent().needsDecision.value).toBe(false)
  })

  it('withdrawal removes the tracker, its cookies and reloads the page', async () => {
    const { scripts, cookies } = setupBrowser()
    const consent = await loadModule()
    consent.acceptAll()
    cookies.set('_ga', 'GA1.1')
    cookies.set('theme', 'dark')
    consent.rejectOptional()
    expect(scripts).toHaveLength(0)
    expect(cookies.has('_ga')).toBe(false)
    expect(cookies.get('theme')).toBe('dark')
    expect(location.reload).toHaveBeenCalled()
  })

  it('asks again when the consent version changed or the decision expired', async () => {
    setupBrowser({
      'cookie-consent': JSON.stringify({
        version: 0,
        decidedAt: new Date().toISOString(),
        categories: { necessary: true, analytics: true, marketing: true },
      }),
    })
    let consent = await loadModule()
    expect(consent.useConsent().needsDecision.value).toBe(true)
    expect(consent.hasConsent('analytics')).toBe(false)

    setupBrowser({
      'cookie-consent': JSON.stringify({
        version: 1,
        decidedAt: new Date(Date.now() - 400 * 86_400_000).toISOString(),
        categories: { necessary: true, analytics: true, marketing: true },
      }),
    })
    consent = await loadModule()
    expect(consent.useConsent().needsDecision.value).toBe(true)
  })
})
