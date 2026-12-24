/**
 * Local axios adapter for exercise and calibration resources; data is stored in the browser localStorage.
 * Used in two cases:
 *  - mock mode without a backend (VITE_USE_MOCKS=true) — for all users;
 *  - guest mode — the user is not signed in, so the results stay only in this browser.
 * Other requests are passed to the real adapter.
 */
import { getAdapter, type AxiosAdapter, type AxiosInstance, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios'
import { DEFAULT_EXERCISE_SETTINGS } from '@/exercises/definitions'
import type { CalibrationRecord, SeriesRecord, SeriesReport } from '@/types/exercise'
import type { ProfileUpdate, StatsPeriod, UserProfile } from '@/types/profile'
import { aggregateStats, MOCK_PROFILE, mockRank, mockSessions } from '@/mocks/profile'
import { t } from '@/i18n'

const MOCK_KEY = 'mock-api'
/** Guest storage (separate from the mock database so as not to mix data) */
export const GUEST_KEY = 'guest-exercise-data'

interface MockDb {
  series: SeriesRecord[]
  calibrations: CalibrationRecord[]
  nextId: number
}

function load(KEY: string): MockDb {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw) as MockDb
  } catch {
    // corrupted data — start with an empty database
  }
  return { series: [], calibrations: [], nextId: 1 }
}

function save(KEY: string, db: MockDb) {
  try {
    localStorage.setItem(KEY, JSON.stringify(db))
  } catch {
    // storage unavailable — the data stays only in the page memory
  }
}

function respond<T>(config: InternalAxiosRequestConfig, status: number, data: T): AxiosResponse {
  // the same ApiResponse<T> wrapper as in the Spring Boot backend
  return {
    data: { success: status < 400, message: status < 400 ? 'OK' : 'Not found', data },
    status,
    statusText: String(status),
    headers: {},
    config,
  }
}

function body<T>(config: InternalAxiosRequestConfig): T {
  return (typeof config.data === 'string' ? JSON.parse(config.data) : config.data) as T
}

/** Paths served by the local adapter */
const LOCAL_PATHS = ['/exercise-series', '/exercise-series/my', '/calibrations', '/calibrations/latest', '/exercise-settings/my', '/v1/patients/me/plan']

const pathOf = (config: InternalAxiosRequestConfig) => (config.url ?? '').replace(/^\/api/, '').split('?')[0]

/** Whether the session has a token (the user is signed in) */
export const hasToken = () => {
  try {
    return !!sessionStorage.getItem('token')
  } catch {
    return false
  }
}

/** Guest mode: the user is not signed in and mock mode is off */
export const isGuest = () => !useMocks && !hasToken()

export function createMockAdapter(fallback: AxiosAdapter): AxiosAdapter {
  return async (config) => {
    const url = pathOf(config)
    const method = (config.method ?? 'get').toLowerCase()
    const KEY = useMocks ? MOCK_KEY : GUEST_KEY
    if (useMocks && url.startsWith('/user/')) return profileMock(config, url, method)
    // mock mode has no server setting: the Warship page stays switched on
    if (useMocks && method === 'get' && url === '/public/warship') {
      return { data: { enabled: true }, status: 200, statusText: '200', headers: {}, config }
    }
    // outside mock mode only the guest exercise resources are served locally
    if (!useMocks && (hasToken() || !LOCAL_PATHS.includes(url))) return fallback(config)
    const db = load(KEY)
    // a small delay so that the UI shows the saving states
    await new Promise((r) => setTimeout(r, 150))

    if (method === 'post' && url === '/exercise-series') {
      const report = body<SeriesReport>(config)
      const record: SeriesRecord = { ...report, id: db.nextId++, savedAt: new Date().toISOString() }
      db.series.unshift(record)
      save(KEY, db)
      return respond(config, 201, record)
    }
    if (method === 'get' && url === '/exercise-series/my') return respond(config, 200, db.series)
    if (method === 'get' && url === '/calibrations/latest') return respond(config, 200, db.calibrations[0] ?? null)
    if (method === 'post' && url === '/calibrations') {
      const record = { ...body<CalibrationRecord>(config), id: db.nextId++ }
      db.calibrations.unshift(record)
      save(KEY, db)
      return respond(config, 201, record)
    }
    if (method === 'get' && url === '/exercise-settings/my') return respond(config, 200, DEFAULT_EXERCISE_SETTINGS)
    if (method === 'get' && url === '/v1/patients/me/plan') return respond(config, 200, { date: null, items: [] })
    // "online" indicator in the header
    if (useMocks && method === 'get' && url === '/auth/ping') return respond(config, 200, 'pong')
    return fallback(config)
  }
}

const PROFILE_KEY = 'mock-profile'

/** Empty state for checking the newcomer UI: ?empty=1 in the page URL */
const emptyRequested = () => {
  try {
    return new URLSearchParams(window.location.search).has('empty')
  } catch {
    return false
  }
}

/** Profile and statistics in mock mode (without the ApiResponse wrapper — like the real backend) */
async function profileMock(config: InternalAxiosRequestConfig, url: string, method: string): Promise<AxiosResponse> {
  await new Promise((r) => setTimeout(r, 600)) // so that the skeleton and the saving state are visible
  const plain = (status: number, data: unknown): AxiosResponse => ({ data, status, statusText: String(status), headers: {}, config })
  const empty = emptyRequested()
  const sessions = empty ? [] : mockSessions(new Date())
  const playTime = sessions.reduce((a, s) => a + s.minutes, 0)
  let profile: UserProfile = { ...MOCK_PROFILE, rank: mockRank(playTime) }
  try {
    const saved = localStorage.getItem(PROFILE_KEY)
    if (saved) profile = { ...profile, ...(JSON.parse(saved) as Partial<UserProfile>) }
  } catch {
    // corrupted data — default profile
  }

  if (method === 'get' && url === '/user/profile') return plain(200, profile)
  if (method === 'patch' && url === '/user/profile') {
    const u = body<ProfileUpdate>(config)
    if (u.name !== undefined && u.name.trim().toLowerCase() === 'admin') {
      return Promise.reject(Object.assign(new Error('Conflict'), { isAxiosError: true, response: plain(409, { message: t('errors.nameTaken') }) }))
    }
    const next: UserProfile = {
      ...profile,
      ...(u.name !== undefined && { name: u.name.trim() }),
      ...(u.fullName !== undefined && { fullName: u.fullName.trim() }),
      ...(u.bio !== undefined && { bio: u.bio.trim() || null }),
      ...(u.avatar !== undefined && { avatar: u.avatar || null }),
    }
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify({ name: next.name, fullName: next.fullName, bio: next.bio, avatar: next.avatar }))
    } catch {
      // storage unavailable — changes last only until a reload
    }
    return plain(200, next)
  }
  if (method === 'get' && url === '/user/stats') {
    const period = ((config.params as { period?: StatsPeriod } | undefined)?.period ?? '30d') as StatsPeriod
    return plain(200, aggregateStats(sessions, period, new Date(), (config.params as { tz?: string } | undefined)?.tz))
  }
  return plain(404, { message: 'Not found' })
}

/** Mock mode is enabled by the VITE_USE_MOCKS=true variable */
export const useMocks = import.meta.env.VITE_USE_MOCKS === 'true'

export function installMockAdapter(instance: AxiosInstance): void {
  const fallback = getAdapter(instance.defaults.adapter ?? ['xhr', 'http', 'fetch'])
  instance.defaults.adapter = createMockAdapter(fallback)
  if (useMocks) console.info('API: mock adapter enabled (VITE_USE_MOCKS=true)')
}
