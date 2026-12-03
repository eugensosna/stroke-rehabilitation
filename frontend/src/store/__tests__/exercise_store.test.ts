import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { CalibrationRecord } from '@/types/exercise'

const latest = vi.hoisted(() => vi.fn())
vi.mock('@/services/calibration_service', () => ({ CalibrationService: { latest, save: vi.fn(async (r) => r) } }))
vi.mock('@/services/exercise_service', async (original) => ({
  ...(await original<object>()),
  ExerciseService: {
    mySettings: async () => ({}),
    mySeries: async () => [],
    myPlan: async () => ({ date: null, items: [] }),
  },
}))
import { useExerciseStore } from '../exercise_store'

const signIn = (email: string) => sessionStorage.setItem('token', `x.${btoa(JSON.stringify({ sub: email, role: 'PATIENT' }))}.x`)
const record = { createdAt: '2026-12-01T10:00:00Z', kind: 'full', ranges: {} } as unknown as CalibrationRecord

describe('exercise_store: зміна користувача без перезавантаження сторінки', () => {
  beforeEach(() => {
    const data = new Map<string, string>()
    vi.stubGlobal('sessionStorage', {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => data.set(k, v),
      removeItem: (k: string) => data.delete(k),
    })
    latest.mockResolvedValue(null)
    setActivePinia(createPinia())
  })

  it('наступний користувач не отримує калібрування попереднього', async () => {
    signIn('a@example.com')
    const store = useExerciseStore()
    await store.load()
    await store.saveCalibration(record)
    signIn('b@example.com')
    await store.load()
    expect(store.calibration).toBeNull()
    expect(store.calibratedThisSession).toBe(false)
  })

  it('гість після входу зберігає щойно зроблене калібрування', async () => {
    const store = useExerciseStore()
    await store.load()
    await store.saveCalibration(record)
    signIn('a@example.com')
    await store.load()
    expect(store.calibration).toEqual(record)
  })
})
