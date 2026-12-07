import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const redirectToWarship = vi.fn()
vi.mock('@/utils/warship', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/warship')>()),
  redirectToWarship: () => redirectToWarship(),
}))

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

describe('Warship redirect during a game', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    redirectToWarship.mockClear()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('Russian-language browser: the first result stays on screen, the redirect follows 3 s later', () => {
    setLanguages(['uk-UA', 'ru-RU'])
    const ex = startGame()

    ex.reportOutcome(true)
    expect(ex.repetitions.value).toBe(1)
    vi.advanceTimersByTime(WARSHIP_REDIRECT_DELAY_MS - 1)
    expect(redirectToWarship).not.toHaveBeenCalled()

    // further results do not restart the countdown
    ex.reportOutcome(false)
    vi.advanceTimersByTime(1)
    expect(redirectToWarship).toHaveBeenCalledTimes(1)
  })

  it('other browsers play without a redirect', () => {
    setLanguages(['de-DE', 'en'])
    const ex = startGame()

    ex.reportOutcome(true)
    vi.advanceTimersByTime(10 * WARSHIP_REDIRECT_DELAY_MS)
    expect(redirectToWarship).not.toHaveBeenCalled()
  })
})
