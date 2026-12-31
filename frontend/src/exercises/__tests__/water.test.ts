/** "Fill the glass" from the frames of a synthetic hand to the report */
import { describe, expect, it } from 'vitest'
import { syntheticHand } from '@/dev/syntheticHand'
import {
  availableExercises, calibrationSteps, effectiveRanges, keepRollRanges, mergeShortCalibration, rollKey, rollRange, rollSign, rotateRange,
  withCurrentDxMin, type RollSample,
} from '@/exercises/calibration'
import { DEFAULT_EXERCISE_SETTINGS, EXERCISES } from '@/exercises/definitions'
import { ExerciseEngine } from '@/exercises/engine'
import { buildSeriesReport } from '@/exercises/report'
import { WaterScene } from '@/games/water'
import { DEFAULT_MODEL_CONFIG, toIsotropic } from '@/model'
import { RollTracker } from '@/model/roll'
import { withDefaultSettings } from '@/services/exercise_service'
import type { CalibrationRanges, ExerciseSettings, PlayingHand, RollDirection } from '@/types/exercise'
import type { HandFrame } from '@/types/landmarks'

const [W, H] = [1280, 720]
const params = DEFAULT_MODEL_CONFIG.calibration
const rad = (deg: number) => (deg * Math.PI) / 180
/** @param deg turn from the thumb up towards the other hand */
const frame = (t: number, hand: PlayingHand, deg: number | null): HandFrame => ({
  landmarks:
    deg === null ? null : syntheticHand({ W, H, size: 140, cy: 0.5, rotation: Math.PI / 2 - 0.185 + rad(deg), mirror: hand === 'left', noise: 0 }),
  handedness: deg === null ? null : hand === 'left' ? 'Left' : 'Right',
  width: W, height: H, timestamp: 1000 + t * 1000, source: 'local',
})

/** Recording of the calibration step: 1.5 s still, then a turn there and back */
function record(hand: PlayingHand, deg: number, rest = 0): RollSample[] {
  const tracker = new RollTracker()
  return Array.from({ length: 8 * 30 }, (_, i) => {
    const t = i / 30
    const a = rest + deg * Math.max(0, Math.min(1, (t - 2) / 1.5, (7 - t) / 1.5))
    return { t, angle: tracker.update(toIsotropic(frame(t, hand, a).landmarks!, W, H)).angle! }
  })
}

const engineFor = (hand: PlayingHand, ranges: CalibrationRanges, direction: RollDirection = 'inward') =>
  new ExerciseEngine(EXERCISES.water, { R: rollRange(ranges, hand, direction) }, {
    settings: DEFAULT_EXERCISE_SETTINGS, startLevel: 1, rollSign: rollSign(hand, direction),
  })

describe('калібрування повороту', () => {
  it.each(['right', 'left'] as const)('рука %s: поворот до іншої руки, діапазон 20° придатний', (hand) => {
    const r = rotateRange(record(hand, 20, 5), hand, 'inward', params)!
    expect(r.xr).toBeCloseTo(rad(5), 2)
    expect(r.xg).toBeCloseTo(rad(25), 1)
    expect(r.unavailable).toBe(false)
    // the other direction and a smaller turn
    expect(rotateRange(record(hand, 20), hand, 'outward', params)!.unavailable).toBe(true)
    expect(rotateRange(record(hand, -30), hand, 'outward', params)!.unavailable).toBe(false)
    expect(rotateRange(record(hand, 15), hand, 'inward', params)!.unavailable).toBe(true)
    expect(rotateRange([], hand, 'inward', params)).toBeNull()
  })

  it('старе калібрування: лише крок rotate, інші показники зберігаються', () => {
    expect(calibrationSteps('short', ['water']).map((s) => s.id)).toEqual(['rotate'])
    expect(calibrationSteps('short', ['pinch', 'water']).map((s) => s.id)).toEqual(['rest', 'pinch', 'rotate'])
    const text = (d: RollDirection) => calibrationSteps('short', ['water'], d)[0].instruction
    expect(text('inward')).not.toBe(text('outward'))
    const old: CalibrationRanges = { O: { xr: 1, xg: 1.5, unavailable: false } }
    const key = rollKey('left', 'inward')
    const fresh: CalibrationRanges = { [key]: { xr: 0, xg: 0.6, unavailable: false } }
    expect(mergeShortCalibration(fresh, old, { R: 2 }, params)).toEqual({ ...old, ...fresh })
  })

  it('кожна рука і напрям мають власний діапазон; повне калібрування не стирає інших', () => {
    const left = { xr: 0.1, xg: 0.6, unavailable: false }
    const right = { xr: 0, xg: 1, unavailable: false }
    const all = keepRollRanges({ R_right_inward: right }, { R_left_inward: left, O: left })
    expect(all).toEqual({ R_left_inward: left, R_right_inward: right })
    const ranges = effectiveRanges(all)
    expect(rollRange(ranges, 'left', 'inward')).toEqual(left)
    expect(rollRange(ranges, 'right', 'inward')).toEqual(right)
    expect(rollRange(ranges, 'right', 'outward')).toEqual(effectiveRanges(null).R)
  })

  it('доступність: без діапазону R гра йде з типовим, замалий діапазон — недоступна', () => {
    const small = { xr: 0, xg: 0.2, unavailable: true }
    const ok = { xr: 0, xg: 0.6, unavailable: false }
    expect(availableExercises({})).toContain('water')
    expect(availableExercises({ R_left_inward: small })).not.toContain('water')
    expect(availableExercises({ R_left_inward: small, R_right_inward: ok })).toContain('water')
    // the specialist has changed the smallest range
    expect(withCurrentDxMin({ R_left_inward: small }, { dxMin: { ...params.dxMin, roll: 0.15 } }).R_left_inward!.unavailable).toBe(false)
    expect(withCurrentDxMin({ R_left_inward: ok }, { dxMin: params.dxMin, dxMinByMetric: { R: 0.8 } }).R_left_inward!.unavailable).toBe(true)
  })

  it('збережені раніше налаштування без roll мають типове значення', () => {
    const old = { dxMin: { distance: 0.2, openness: 0.15, flexion: 0.35 } } as unknown as Partial<ExerciseSettings>
    expect(withDefaultSettings(old).dxMin).toMatchObject({ distance: 0.2, roll: 0.35 })
  })
})

describe('керування поворотом', () => {
  it.each([['right', 'inward', 1], ['left', 'inward', 1], ['right', 'outward', -1], ['left', 'outward', -1]] as const)(
    'рука %s, напрям %s: u зростає лише у вибраному напрямку', (hand, direction, k) => {
      const ranges = { [rollKey(hand, direction)]: { xr: 0, xg: rad(40), unavailable: false } }
      const at = (deg: number) => {
        const e = engineFor(hand, ranges, direction)
        let u = 0
        for (let i = 0; i < 60; i++) u = e.process(frame(i / 30, hand, deg)).u
        return u
      }
      expect(at(k * 20)).toBeCloseTo(0.5, 1)
      expect(at(k * 60)).toBe(1)
      expect(at(-k * 30)).toBe(0)
    })

  it('втрата кисті: feedback.roll зникає відразу, пауза — після t_lost; спроби не починаються', () => {
    const e = engineFor('right', {})
    const upd = (t: number, deg: number | null) => e.process(frame(t, 'right', deg))
    for (let i = 0; i < 30; i++) expect(upd(i / 30, 30)).toMatchObject({ state: 'Waiting', feedback: { roll: { reliable: true } } })
    expect(upd(1, null)).toMatchObject({ state: 'Waiting', feedback: { roll: null } })
    expect(upd(2.5, null).state).toBe('Paused')
    expect(e.gameOutcome(true)).toEqual([])
    expect(e.repetitions).toHaveLength(0)
  })

  it('коротка проєкція: кут утримується, через мить — підказка', () => {
    const e = engineFor('right', {})
    let u = 0
    for (let i = 0; i < 60; i++) u = e.process(frame(i / 30, 'right', 25)).u
    const edge = (t: number) => {
      const f = frame(t, 'right', 25)
      // the knuckle line points at the camera
      f.landmarks![17] = { ...f.landmarks![5], z: 0.2 }
      return e.process(f)
    }
    let last = edge(2)
    for (let i = 1; i < 60; i++) last = edge(2 + i / 30)
    expect(last.feedback.roll).toEqual({ reliable: false })
    expect(last.hint).toBe('turnHand')
    expect(Math.abs(last.u - u)).toBeLessThan(0.25)
    let back = last
    for (let i = 0; i < 60; i++) back = e.process(frame(4 + i / 30, 'right', 25))
    expect(back.hint).toBeNull()
    expect(back.u).toBeCloseTo(u, 1)
  })
})

describe('серія від кадрів до звіту', () => {
  it.each(['right', 'left'] as const)('рука %s з діапазоном 20° наливає склянки до позначки', (hand) => {
    const ranges = { [rollKey(hand, 'inward')]: rotateRange(record(hand, 20), hand, 'inward', params)! }
    const engine = engineFor(hand, ranges)
    const scene = new WaterScene({
      onReady: () => engine.beginRepetition(),
      onResult: ({ success, ...rest }) => void engine.gameOutcome(success, rest),
    }, () => 0.5)
    const s = scene as unknown as { glass: { level: number; mark: number }; phase: string }
    scene.setActive(true, 3)
    let deg = 0
    let t = 0
    for (; t < 60 && engine.repetitions.length < 3; t += 1 / 30) {
      // the patient turns the hand back shortly before the mark
      const wanted = s.phase === 'pour' && s.glass.level < s.glass.mark - 0.04 ? 20 : 0
      deg += Math.max(-1.5, Math.min(1.5, wanted - deg))
      const upd = engine.process(frame(t, hand, deg))
      scene.setHand(!!upd.feedback.roll)
      scene.update(1 / 30, { u: upd.u, state: upd.state, thetaG: 0.5, thetaR: engine.config.fsm.thetaR, handPos: null })
    }
    const r = buildSeriesReport({
      definition: EXERCISES.water, repetitions: engine.repetitions, calibration: engine.calibration, startLevel: 1, endLevel: engine.level,
      startedAt: new Date(0), seriesStartT: 1, frameStats: engine.frameStats(), playingHand: hand,
    })
    expect(r).toMatchObject({ exerciseId: 'water', attempts: 3, successes: 3, assistedCount: 0, playingHand: hand, amplitudeUnit: 'deg' })
    expect(r.endLevel).toBeGreaterThan(1)
    expect(r.meanAmplitude).toBeGreaterThan(17)
    expect(r.meanAmplitude).toBeLessThan(21)
    expect(r.meanFillError).toBeLessThan(0.1)
    expect(r.ranges).toEqual([{ metric: 'R', xr: expect.closeTo(0, 0), xg: expect.closeTo(20, 0) }])
    for (const rep of r.repetitions) expect(rep).toMatchObject({ metric: 'R', pourCount: 1, assisted: false })
  })

  it('успіх із допомогою не підвищує рівень; рух до початку повторення не рахується', () => {
    const e = engineFor('right', {})
    for (let i = 0; i < 4; i++) {
      for (let k = 0; k < 40; k++) e.process(frame(i * 4 + k / 30, 'right', 60))
      e.beginRepetition()
      for (let k = 40; k < 120; k++) e.process(frame(i * 4 + k / 30, 'right', k < 60 ? 60 : 50))
      e.gameOutcome(true, { assisted: i < 3, fillError: -0.02, pourCount: 1 })
    }
    expect(e.level).toBe(1)
    const x = e.repetitions[1].x
    expect(Math.max(...x) - Math.min(...x)).toBeLessThan(rad(12))
  })
})
