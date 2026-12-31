import { afterEach, describe, expect, it, vi } from 'vitest'
import { EXERCISES } from '@/exercises/definitions'
import { withCurrentDxMin } from '@/exercises/calibration'
import { settingsFor, withDefaultSettings } from '@/services/exercise_service'
import type { SeriesRecord } from '@/types/exercise'
import { assistedText, flexionByFinger, formatAmplitude, groupByDay, isolationByFinger, journalCsv, lowQuality, metricLabel, rangeHistory, sideMeansText, sidesText, trends } from '@/utils/journal'
import { editableSettings, LEVEL_FIELDS, RANGE_FIELDS, readField, validateSettings, writeField } from '@/utils/settingsForm'
import { currentRole } from '@/utils/role'

const series = (over: Partial<SeriesRecord>): SeriesRecord => ({
  id: 1,
  savedAt: '2026-11-13T10:05:00Z',
  exerciseId: 'isolatedFinger',
  startedAt: '2026-11-13T10:00:00Z',
  attempts: 4,
  successes: 3,
  successRatePct: 75,
  meanAmplitude: 62.5,
  maxAmplitude: 80,
  amplitudeUnit: 'deg',
  frequencyHz: null,
  rhythmCvPct: null,
  meanHoldTimeS: 0.9,
  meanIsolation: 0.7,
  ranges: [{ metric: 'Phi2', xr: 20, xg: 110 }],
  startLevel: 1,
  endLevel: 2,
  activeDurationMin: 1.5,
  detectionRatePct: 98,
  trackingMode: 'local',
  meanFps: 29.7,
  repetitions: [],
  ...over,
})
const rep = (target: 1 | 2 | 3, isolation: number | null) =>
  ({ index: 1, target, metric: `Phi${target}`, startS: 0, goalS: 1, endS: 2, success: true, level: 1, amplitude: 60,
    holdTimeS: 1, isolation, pausedBefore: false, jointAnglesDeg: null }) as SeriesRecord['repetitions'][number]

describe('журнал фахівця', () => {
  it('групує серії за днями і зберігає порядок', () => {
    const days = groupByDay([
      series({ id: 3, startedAt: '2026-11-14T12:00:00Z' }),
      series({ id: 2, startedAt: '2026-11-13T12:30:00Z' }),
      series({ id: 1, startedAt: '2026-11-13T12:00:00Z' }),
    ])
    expect(days.map((d) => d.series.map((s) => s.id))).toEqual([[3], [2, 1]])
  })

  it('CSV: BOM, крапка з комою, десяткова кома, порожні клітинки замість null', () => {
    const csv = journalCsv([series({})])
    expect(csv.startsWith('﻿')).toBe(true)
    const [header, row] = csv.slice(1).split('\r\n')
    expect(header!.split(';')).toHaveLength(34)
    const cells = row!.split(';')
    expect(cells).toHaveLength(34)
    expect(cells[5]).toBe('62,5')
    expect(cells[8]).toBe('')
    expect(cells[18]).toBe('достатня')
    expect(cells[1]).toBe(EXERCISES.isolatedFinger.title)
  })

  it('теніс: удари з допомогою і рука в журналі та CSV', () => {
    const tennis = series({ exerciseId: 'tennis', attempts: 10, successes: 8, assistedCount: 3, playingHand: 'left' })
    expect(assistedText(tennis)).toBe('Відбито: 8 з 10, з них з допомогою: 3')
    expect(assistedText(series({}))).toBeNull()
    expect(journalCsv([tennis]).trimEnd().split(';').slice(-14, -10)).toEqual(['3', 'ліва', '', ''])
  })

  it('фрукти: помічник і причина закінчення', () => {
    const fruits = series({
      exerciseId: 'fruits', attempts: 30, successes: 22, assistedCount: 6, playingHand: 'right', endReason: 'bomb', helperShare: 20.5,
    })
    expect(assistedText(fruits)).toBe('Розрізано: 22 з 30, з них з помічником: 6. Закінчено: бомба')
    expect(journalCsv([fruits]).trimEnd().split(';').slice(-14, -10)).toEqual(['6', 'права', 'бомба', '20,5'])
  })

  it('шарики: результат кожної руки в журналі та CSV', () => {
    const balloons = series({
      exerciseId: 'balloonPop', attempts: 30, successes: 26, assistedCount: 3,
      sides: {
        left: { attempts: 15, own: 9, assisted: 3, meanReachTimeS: 4.25, meanPathEfficiency: 0.61 },
        right: { attempts: 15, own: 14, assisted: 0, meanReachTimeS: 2.1, meanPathEfficiency: null },
      },
    })
    expect(sidesText(balloons)).toBe('Ліва: 9 з 15 (допомога: 3). Права: 14 з 15')
    expect(sideMeansText(balloons, 'left')).toBe('Ліва: 4,3 с, прямота руху 61 %')
    expect(sideMeansText(balloons, 'right')).toBe('Права: 2,1 с, прямота руху —')
    expect(assistedText(balloons)).toBeNull()
    expect(sidesText(series({}))).toBeNull()
    expect(journalCsv([balloons]).trimEnd().split(';').slice(-10)).toEqual(['15', '9', '3', '4,25', '0,61', '15', '14', '0', '2,1', ''])
  })

  it('склянка: рядок підсумку, відхилення і назви діапазонів', () => {
    const water = series({ exerciseId: 'water', attempts: 10, successes: 7, assistedCount: 2, playingHand: 'right', meanAmplitude: 48.2, meanFillError: 0.053 })
    expect(assistedText(water)).toBe('Налито правильно: 7 з 10, з допомогою: 2. Поворот: у середньому 48°')
    expect(journalCsv([water]).trimEnd().split(';').slice(-15, -12)).toEqual(['0,053', '2', 'права'])
    expect(metricLabel('R')).toBe('R')
    expect(metricLabel('R_left_inward')).toBe('R: ліва, до іншої руки')
  })

  it('одиниці та позначення показників', () => {
    expect(formatAmplitude(62.5, 'deg')).toMatch(/^6[23]°$/)
    expect(formatAmplitude(0.714, 's')).toBe('0,71')
    expect(formatAmplitude(0.2, 'frame')).toBe('20 %')
    expect(formatAmplitude(null, 's')).toBe('—')
    expect(metricLabel('Phi3')).toBe('Φ₃')
    expect(metricLabel('O')).toBe('O')
  })

  it('середня ізольованість за пальцями', () => {
    const s = series({ repetitions: [rep(2, 0.6), rep(2, 0.8), rep(3, 0.5), rep(1, null)] })
    const v = isolationByFinger(s)
    expect(v[2]).toBeCloseTo(0.7)
    expect(v[3]).toBe(0.5)
    expect(v[1]).toBeUndefined()
  })

  it('історія діапазонів — у градусах', () => {
    const ok = { xr: 0, xg: Math.PI / 2, unavailable: false }
    expect(rangeHistory([{ createdAt: '2026-11-13T10:00:00Z', kind: 'full', ranges: { Phi2: ok } }], 'Phi2')[0]!.xg).toBeCloseTo(90)
  })
})

describe('якість відстеження і динаміка', () => {
  it('позначає серію з малою часткою кадрів з кистю або низькою частотою обробки', () => {
    expect(lowQuality({ detectionRatePct: 80, meanFps: 15 })).toBe(false)
    expect(lowQuality({ detectionRatePct: 79.9, meanFps: 30 })).toBe(true)
    expect(lowQuality({ detectionRatePct: 99, meanFps: 14.9 })).toBe(true)
    expect(journalCsv([series({ meanFps: 5 })])).toContain('Низька якість відстеження')
  })

  it('сумарні кути Φ_k і середнє за пальцями, усереднені за повтореннями', () => {
    const withAngles = (jointAnglesDeg: number[][] | null) => ({ ...rep(2, null), jointAnglesDeg })
    const v = flexionByFinger(series({
      repetitions: [
        withAngles([[10, 10], [10, 10, 10], [10, 10, 10], [10, 10, 10], [30, 30, 30]]),
        withAngles([[20, 20], [10, 10, 10], [10, 10, 10], [10, 10, 10], [40, 40, 40]]),
        withAngles(null),
      ],
    }))!
    expect(v.fingers).toEqual({ 1: 30, 2: 30, 3: 30, 4: 30, 5: 105 })
    expect(v.mean).toBe(45)
    expect(flexionByFinger(series({}))).toBeNull()
  })

  it('порівнює перший і останній день без серій низької якості', () => {
    const [r] = trends([
      series({ id: 4, startedAt: '2026-11-15T10:00:00Z', successRatePct: 0, meanFps: 3 }),
      series({ id: 3, startedAt: '2026-11-14T10:00:00Z', successRatePct: 90, endLevel: 5 }),
      series({ id: 2, startedAt: '2026-11-13T11:00:00Z', successRatePct: 60 }),
      series({ id: 1, startedAt: '2026-11-13T10:00:00Z', successRatePct: 40 }),
    ])
    expect(r).toMatchObject({ exercise: 'isolatedFinger', series: 4, days: 3 })
    expect(r!.first).toMatchObject({ successRatePct: 50, level: 2, frequencyHz: null })
    expect(r!.last).toMatchObject({ successRatePct: 90, level: 5 })
    // one training day — nothing to compare with
    expect(trends([series({})])[0]!.last.successRatePct).toBeNull()
  })
})

describe('форма налаштувань', () => {
  const defaults = () => editableSettings(withDefaultSettings({}))

  it('типові налаштування допустимі', () => {
    expect(validateSettings(defaults())).toEqual([])
  })

  it('«Фрукти і шабля»: типово 30 повторень, решта — спільні значення; фахівець може змінити', () => {
    const s = withDefaultSettings({ repetitionsPerSeries: 8 })
    expect(settingsFor(s, 'fruits')).toMatchObject({ repetitionsPerSeries: 30, levels: s.levels })
    expect(settingsFor(s, 'tennis').repetitionsPerSeries).toBe(8)
    s.perExercise = { fruits: { repetitionsPerSeries: 12, targetFrequencyHz: 0.2, levels: s.levels } }
    expect(settingsFor(s, 'fruits').repetitionsPerSeries).toBe(12)
  })

  it('перерахунок одиниць туди й назад', () => {
    const s = defaults()
    const theta = LEVEL_FIELDS.find((f) => f.path === 'levels.thetaG1')!
    const flexion = RANGE_FIELDS.find((f) => f.path === 'dxMinByMetric.Phi3')!
    expect(readField(s.perExercise!.pinch!, theta)).toBe(50)
    writeField(s.perExercise!.pinch!, theta, 65)
    expect(settingsFor(s, 'pinch').levels.thetaG1).toBe(0.65)
    expect(settingsFor(s, 'openClose').levels.thetaG1).toBe(0.5)
    writeField(s, flexion, 30)
    expect(s.dxMinByMetric!.Phi3).toBeCloseTo(Math.PI / 6, 3)
    expect(s.dxMinByMetric!.Phi4).toBeCloseTo(s.dxMin.flexion)
    expect(readField(s, flexion)).toBe(30)
  })

  it('знаходить несумісні значення і називає вправу', () => {
    const errors = (change: (s: ReturnType<typeof defaults>) => void) => {
      const s = defaults()
      change(s)
      return validateSettings(s).map((e) => [e.code, e.exercise])
    }
    const levels = (s: ReturnType<typeof defaults>) => s.perExercise!.pinch!.levels
    expect(errors((s) => (s.exercises = []))).toEqual([['noExercises', undefined]])
    expect(errors((s) => (s.dxMinByMetric!.d2 = 0))).toEqual([['range', undefined]])
    expect(errors((s) => (levels(s).Lmin = 11))).toEqual([['levels', 'pinch']])
    expect(errors((s) => (levels(s).thetaG1 = NaN))).toEqual([['range', 'pinch']])
    expect(errors((s) => (levels(s).Lmax = 2.5))).toEqual([['range', 'pinch']])
    expect(errors((s) => (levels(s).tMaxMin = 9))).toEqual([['attemptTime', 'pinch']])
    expect(errors((s) => (levels(s).dTHold = 1))).toEqual([['holdTooLong', 'pinch']])
  })

  it('новий Δx_min змінює доступність без повторного калібрування', () => {
    const ranges = { d2: { xr: 0.9, xg: 0.6, unavailable: false }, X: { xr: 0, xg: 0.01, unavailable: false } }
    const s = defaults()
    expect(withCurrentDxMin(ranges, s)).toEqual(ranges)
    s.dxMinByMetric!.d2 = 0.4
    expect(withCurrentDxMin(ranges, s).d2!.unavailable).toBe(true)
  })
})

describe('роль з маркера доступу', () => {
  afterEach(() => vi.unstubAllGlobals())
  const withToken = (token: string | null) => vi.stubGlobal('sessionStorage', { getItem: () => token })

  it('читає роль, а без маркера або з пошкодженим повертає null', () => {
    withToken(`h.${btoa(JSON.stringify({ sub: 'a@b.c', role: 'SPECIALIST' })).replace(/=+$/, '')}.s`)
    expect(currentRole()).toBe('SPECIALIST')
    withToken(null)
    expect(currentRole()).toBeNull()
    withToken('broken.token')
    expect(currentRole()).toBeNull()
  })
})
