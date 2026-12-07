import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const router = vi.hoisted(() => ({ replace: vi.fn() }))
vi.mock('@/router', () => ({ default: router }))

const service = vi.hoisted(() => ({ status: vi.fn(), markShown: vi.fn() }))
vi.mock('@/services/warship_service', () => ({ WarshipService: service }))

import { useExercise } from '@/composables/useExercise'
import { effectiveRanges } from '@/exercises/calibration'
import { DEFAULT_EXERCISE_SETTINGS, EXERCISES } from '@/exercises/definitions'
import { WARSHIP_REDIRECT_DELAY_MS } from '@/utils/warship'

function startGame() {
  const ex = useExercise(EXERCISES.arkanoid, effectiveRanges(null), DEFAULT_EXERCISE_SETTINGS, { onFrame: () => () => {} }, { startLevel: 1 })
  ex.setField(0, 50)
  ex.start()
  return ex
}

function setLanguages(languages: string[]) {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(languages)
}

/** Lets the status request and the lazy router import settle */
const settle = () => vi.advanceTimersByTimeAsync(0)

describe('Warship redirect during a game', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    router.replace.mockClear()
    service.status.mockReset()
    service.markShown.mockReset().mockResolvedValue(undefined)
    sessionStorage.clear()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    sessionStorage.clear()
  })

  it('guest with a Russian-language browser: the first result stays on screen, the redirect follows 3 s later', async () => {
    setLanguages(['uk-UA', 'ru-RU'])
    const ex = startGame()

    ex.reportOutcome(true)
    expect(ex.repetitions.value).toBe(1)
    await settle()
    await vi.advanceTimersByTimeAsync(WARSHIP_REDIRECT_DELAY_MS - 1)
    expect(router.replace).not.toHaveBeenCalled()

    // further results do not restart the countdown
    ex.reportOutcome(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(router.replace).toHaveBeenCalledTimes(1)
    expect(router.replace).toHaveBeenCalledWith({ name: 'Warship' })
    // a guest has no server-side record
    expect(service.status).not.toHaveBeenCalled()
    expect(service.markShown).not.toHaveBeenCalled()
  })

  it('other browsers play without a redirect', async () => {
    setLanguages(['de-DE', 'en'])
    const ex = startGame()

    ex.reportOutcome(true)
    await vi.advanceTimersByTimeAsync(10 * WARSHIP_REDIRECT_DELAY_MS)
    expect(router.replace).not.toHaveBeenCalled()
  })

  it('signed-in user, not shown yet today: redirect and record the showing', async () => {
    setLanguages(['ru'])
    sessionStorage.setItem('token', 'jwt')
    service.status.mockResolvedValue({ exempt: false, showToday: true, proof: null })
    const ex = startGame()

    ex.reportOutcome(true)
    await settle()
    await vi.advanceTimersByTimeAsync(WARSHIP_REDIRECT_DELAY_MS)
    expect(router.replace).toHaveBeenCalledTimes(1)
    expect(service.markShown).toHaveBeenCalledTimes(1)
  })

  it('signed-in user already shown today, or exempt: plays on', async () => {
    setLanguages(['ru'])
    sessionStorage.setItem('token', 'jwt')
    service.status.mockResolvedValue({ exempt: true, showToday: false, proof: null })
    const ex = startGame()

    ex.reportOutcome(true)
    await settle()
    await vi.advanceTimersByTimeAsync(10 * WARSHIP_REDIRECT_DELAY_MS)
    expect(router.replace).not.toHaveBeenCalled()
    expect(service.markShown).not.toHaveBeenCalled()
  })

  it('status request fails: the game is not blocked', async () => {
    setLanguages(['ru'])
    sessionStorage.setItem('token', 'jwt')
    service.status.mockRejectedValue(new Error('offline'))
    const ex = startGame()

    ex.reportOutcome(true)
    await settle()
    await vi.advanceTimersByTimeAsync(10 * WARSHIP_REDIRECT_DELAY_MS)
    expect(router.replace).not.toHaveBeenCalled()
  })
})
