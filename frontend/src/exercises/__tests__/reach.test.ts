import { describe, expect, it } from 'vitest'
import { syntheticHand, type SyntheticHandParams } from '@/dev/syntheticHand'
import { effectiveRanges } from '@/exercises/calibration'
import { DEFAULT_EXERCISE_SETTINGS, EXERCISES } from '@/exercises/definitions'
import { ExerciseEngine } from '@/exercises/engine'
import { ReachHistory } from '@/exercises/reach'
import { buildSeriesReport } from '@/exercises/report'
import { TENNIS_CONFIG } from '@/games/tennis'
import type { HandFrame } from '@/types/landmarks'

const W = 640
const H = 480

const frame = (t: number, p: SyntheticHandParams | null): HandFrame => ({
  landmarks: p && syntheticHand({ W, H, size: 80, cy: 0.6, ...p }),
  handedness: p && 'Right',
  width: W,
  height: H,
  timestamp: 1000 + t * 1000,
  source: 'local',
})
const engine = (startLevel = 1) =>
  new ExerciseEngine(EXERCISES.tennis, effectiveRanges(null), { settings: DEFAULT_EXERCISE_SETTINGS, startLevel })

describe('показник Y і проміжок кисті', () => {
  const feedback = (p: SyntheticHandParams) => {
    const upd = engine().process(frame(0, p))
    return { u: upd.u, reach: upd.feedback.reach!, hand: upd.feedback.hand }
  }

  it('пальці вгору: верхня точка вища за центр, нижня — центр', () => {
    const { u, reach, hand } = feedback({})
    expect(reach.top).toBeGreaterThan(u + 0.1)
    expect(reach.bottom).toBeCloseTo(u)
    // the game does not receive the landmarks
    expect(hand).toBeUndefined()
  })

  it('пальці вниз: нижня точка нижча за центр, верхня — центр', () => {
    const { u, reach } = feedback({ rotation: Math.PI, cy: 0.4 })
    expect(reach.bottom).toBeLessThan(u - 0.1)
    expect(reach.top).toBeCloseTo(u)
  })

  it('кулак: проміжок вужчий, ніж з випрямленими пальцями, і містить центр', () => {
    const open = feedback({}).reach
    const { u, reach } = feedback({ flex: { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1 } })
    expect(reach.top - reach.bottom).toBeLessThan((open.top - open.bottom) / 2)
    expect(reach.top).toBeGreaterThanOrEqual(u)
    expect(reach.bottom).toBeLessThanOrEqual(u)
  })

  it('вища кисть — більше u; без кисті проміжку немає', () => {
    expect(feedback({ cy: 0.5 }).u).toBeGreaterThan(feedback({ cy: 0.7 }).u)
    expect(engine().process(frame(0, null)).feedback.reach).toBeNull()
  })
})

describe('допомога пацієнтові', () => {
  const T_HIT = 10
  /** History of a point-like hand, the height as a function of the time before the hit */
  const helps = (y: number, height: (before: number) => number) => {
    const h = new ReachHistory(TENNIS_CONFIG)
    for (let i = 0; i <= 60; i++) {
      const before = (60 - i) / 30
      h.push(T_HIT - before, { top: height(before), bottom: height(before) })
    }
    return h.helps(y, T_HIT)
  }

  it('рука піднялася і впала за 0,5 с до удару', () => {
    expect(helps(0.9, (b) => (Math.abs(b - 0.5) < 0.06 ? 0.9 : 0.1))).toBe(true)
  })
  it('ривок між двома кадрами', () => {
    const h = new ReachHistory(TENNIS_CONFIG)
    h.push(9.5, { top: 0.1, bottom: 0.1 })
    h.push(9.6, { top: 1, bottom: 0.8 })
    expect(h.helps(0.5, T_HIT)).toBe(true)
  })
  it('рука пройшла понад половину відстані — так, третину — ні', () => {
    expect(helps(0.9, (b) => (b > 0.5 ? 0.1 : 0.55))).toBe(true)
    expect(helps(0.9, (b) => (b > 0.5 ? 0.1 : 0.37))).toBe(false)
    expect(helps(0.1, (b) => (b > 0.5 ? 0.9 : 0.45))).toBe(true)
  })
  it('рух, менший за reachMin, не зараховується', () => {
    expect(helps(0.6, (b) => (b > 0.5 ? 0.45 : 0.51))).toBe(false)
  })
  it('рука нерухома або рухалася в протилежний бік', () => {
    expect(helps(0.9, () => 0.2)).toBe(false)
    expect(helps(0.9, (b) => (b > 0.5 ? 0.5 : 0.1))).toBe(false)
  })
  it('рух був раніше ніж tReach', () => {
    expect(helps(0.9, (b) => (b > 1 && b < 1.4 ? 0.9 : 0.1))).toBe(false)
  })
})

describe('удар з допомогою у вправі', () => {
  it('успіх, але рівень не підвищується', () => {
    const exact = engine(3)
    const helped = engine(3)
    for (let i = 0; i < 6; i++) {
      exact.gameOutcome(true, { assisted: false })
      expect(helped.gameOutcome(true, { assisted: true }).map((e) => e.type)).toEqual(['success', 'repetitionEnd'])
    }
    expect(exact.level).toBeGreaterThan(3)
    expect(helped.level).toBe(3)
    // an exact hit after an assisted one is still the first of the two in a row
    helped.gameOutcome(true, { assisted: false })
    expect(helped.level).toBe(3)
    helped.gameOutcome(false)
    expect(helped.level).toBe(2)
  })

  it('звіт: кількість ударів з допомогою, рука, амплітуда по вертикалі', () => {
    const e = engine()
    for (let i = 0; i < 60; i++) e.process(frame(i / 30, { cy: 0.6 + 0.15 * Math.sin(i / 6) }))
    e.gameOutcome(true, { assisted: true })
    e.gameOutcome(true, { assisted: false })
    e.gameOutcome(false)
    const report = buildSeriesReport({
      definition: EXERCISES.tennis,
      repetitions: e.repetitions,
      calibration: effectiveRanges(null),
      startLevel: 1,
      endLevel: e.level,
      startedAt: new Date(0),
      seriesStartT: 1,
      frameStats: e.frameStats(),
      playingHand: 'left',
    })
    expect(report).toMatchObject({ successes: 2, attempts: 3, assistedCount: 1, playingHand: 'left', amplitudeUnit: 'frame' })
    expect(report.repetitions[0]).toMatchObject({ metric: 'Y', assisted: true })
    expect(report.maxAmplitude!).toBeGreaterThan(0.2)
    expect(report.maxAmplitude!).toBeLessThan(0.35)
  })
})
