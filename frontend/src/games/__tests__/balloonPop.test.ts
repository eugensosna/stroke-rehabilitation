import { describe, expect, it, vi } from 'vitest'
import { useExercise } from '@/composables/useExercise'
import { seededRng, syntheticHand } from '@/dev/syntheticHand'
import { effectiveRanges } from '@/exercises/calibration'
import { DEFAULT_EXERCISE_SETTINGS, EXERCISES } from '@/exercises/definitions'
import { ExerciseEngine } from '@/exercises/engine'
import { BALLOON_POP_CONFIG as C, BalloonPopScene, FIELD_H, FIELD_W, toField, type Balloon, type BalloonResult, type NeedleHand, type Side } from '@/games/balloonPop'
import type { SceneInput } from '@/games/common'
import type { Point } from '@/games/slice'
import type { HandFrame } from '@/types/landmarks'

const DT = 1 / 30
const input = (state: SceneInput['state'] = 'Waiting'): SceneInput => ({ u: 0, state, thetaG: 1, thetaR: 0, handPos: null })
/** Field → screen fractions */
const screen = (p: Point): Point => ({ x: 0.25 + p.x / FIELD_W / 2, y: 0.25 + p.y / FIELD_H / 2 })
const needle = (tip: Point, center: Point = { x: tip.x, y: tip.y + 100 }): NeedleHand => ({ tip: screen(tip), center: screen(center), outline: [] })

interface Inner {
  balloons: Balloon[]
  cactus: Point | null
  launched: number
  sideCount: Record<Side, number>
}
type Hands = Partial<Record<Side, Point | null>>

function game({ total = 1000, seed = 1, level = 1, quiet = true } = {}) {
  const results: BalloonResult[] = []
  const onSpeedUp = vi.fn()
  const scene = new BalloonPopScene({ onResult: (r) => results.push(r), onSpeedUp }, seededRng(seed))
  const s = scene as unknown as Inner & { wait: number }
  let now = 0
  const start = () => {
    scene.setLevel(level)
    scene.setActive(true, total)
    // only the balloons put by the test
    if (quiet) {
      s.wait = Infinity
      s.cactus = null
    }
  }
  start()
  const hands = ({ left, right }: Hands) =>
    scene.setHands({ left: left ? needle(left) : null, right: right ? needle(right) : null }, now)
  /** One camera frame and one render */
  const step = (h: Hands = {}, state: SceneInput['state'] = 'Waiting') => {
    now += DT
    hands(h)
    scene.update(DT, input(state))
  }
  const put = (side: Side, x: number, y: number, v = 0): Balloon => {
    const b: Balloon = { side, r: 46, v, cx: x, x, y, phase: 0, age: 0, from: { left: null, right: null } }
    s.balloons.push(b)
    return b
  }
  /** Pops a balloon with the given hand */
  const pop = (side: Side, hand: Side) => {
    const b = put(side, side === 'left' ? 200 : 600, 250)
    step({ [hand]: b })
    step()
  }
  const lose = (n: number) => {
    for (let i = 0; i < n; i++) put('left', 200, -46, 1)
    step()
    step()
  }
  return { results, onSpeedUp, scene, s, start, step, put, pop, lose, advance: (dt: number) => (now += dt), hands }
}

describe('прокол', () => {
  it('лише вістрям: кисть на шарику нічого не робить', () => {
    const g = game()
    const b = g.put('left', 200, 250)
    for (let i = 1; i < 10; i++) {
      g.advance(DT)
      g.scene.setHands({ left: needle({ x: 200, y: 150 }, { x: b.x, y: b.y }), right: null }, i * DT)
    }
    expect(g.results).toEqual([])
    g.step({ left: { x: 200, y: 210 } })
    expect(g.results).toMatchObject([{ side: 'left', hand: 'left', assisted: false }])
  })

  it('зона проколу — намальований шарик', () => {
    const g = game()
    g.put('left', 200, 250)
    g.step({ left: { x: 200 + 47 + C.sway, y: 250 } })
    expect(g.results).toHaveLength(0)
    g.step({ left: { x: 200 + 40, y: 250 } })
    expect(g.results).toHaveLength(1)
  })

  it('швидкий рух крізь шарик між двома кадрами зараховано', () => {
    const g = game()
    g.put('right', 600, 250)
    g.step({ right: { x: 450, y: 250 } })
    g.step({ right: { x: 780, y: 250 } })
    expect(g.results).toMatchObject([{ side: 'right', hand: 'right' }])
  })

  it('після втрати кисті або довгої перерви відрізка немає', () => {
    const g = game()
    g.put('right', 600, 250)
    g.step({ right: { x: 450, y: 250 } })
    g.step()
    g.step({ right: { x: 780, y: 250 } })
    g.advance(1)
    g.step({ right: { x: 450, y: 250 } })
    expect(g.results).toHaveLength(0)
  })

  it('друга рука допомагає; якщо дістали обидві — рахується своя', () => {
    const g = game()
    g.pop('left', 'right')
    expect(g.results[0]).toMatchObject({ side: 'left', hand: 'right', assisted: true })
    const b = g.put('left', 200, 250)
    g.step({ left: b, right: b })
    expect(g.results[1]).toMatchObject({ side: 'left', hand: 'left', assisted: false })
  })

  it('час і прямота шляху; шарик, що прилетів до руки, за шляхом не оцінюється', () => {
    const g = game()
    g.step({ left: { x: 200, y: 450 } })
    const b = g.put('left', 200, 100)
    // a detour: 100 aside and back
    for (const p of [{ x: 200, y: 450 }, { x: 300, y: 450 }, { x: 200, y: 450 }, { x: 200, y: 300 }, b]) g.step({ left: p })
    const [r] = g.results
    expect(r.reachTimeS).toBeCloseTo(4 * DT)
    // the way down to the edge of the balloon: 450 − 146
    expect(r.pathEfficiency!).toBeCloseTo(304 / 504, 1)
    g.step()
    g.put('left', 200, 300, 200)
    for (let i = 0; i < 60; i++) g.step({ left: { x: 200, y: 200 } })
    expect(g.results[1].pathEfficiency).toBeNull()
  })

  it('середня половина кадру дістає до всіх країв поля', () => {
    expect(toField({ x: 0.25, y: 0.25 })).toEqual({ x: 0, y: 0 })
    expect(toField({ x: 0.9, y: 0.75 })).toEqual({ x: FIELD_W, y: FIELD_H })
  })
})

describe('прискорення', () => {
  it('після 5 правильних проколів; допомога не рахується; шарики в польоті не прискорюються', () => {
    const g = game()
    const flying = g.put('right', 600, 400, 1)
    for (let i = 0; i < 4; i++) g.pop('left', 'left')
    for (let i = 0; i < 6; i++) g.pop('left', 'right')
    expect(g.scene.speed).toBe(65)
    g.pop('left', 'left')
    expect(g.scene.speed).toBeCloseTo(65 * 1.08)
    expect(g.onSpeedUp).toHaveBeenCalledTimes(1)
    expect(flying.v).toBe(1)
  })

  it('не вище speedMax', () => {
    const g = game({ level: 10 })
    for (let i = 0; i < 100; i++) g.pop('right', 'right')
    expect(g.scene.speed).toBe(C.speedMax)
    // 110 · 1.08^5 is above 150
    expect(g.onSpeedUp).toHaveBeenCalledTimes(5)
  })

  it('3 пропуски поспіль — крок назад, але не нижче початкової; нова серія — з початку', () => {
    const g = game()
    for (let i = 0; i < 10; i++) g.pop('left', 'left')
    g.lose(2)
    g.pop('left', 'right')
    g.lose(2)
    expect(g.scene.speed).toBeCloseTo(65 * 1.08 ** 2)
    g.lose(1)
    expect(g.scene.speed).toBeCloseTo(65 * 1.08)
    g.lose(9)
    expect(g.scene.speed).toBe(65)
    for (let i = 0; i < 5; i++) g.pop('left', 'left')
    g.scene.setActive(false)
    g.start()
    expect(g.scene.speed).toBe(65)
  })
})

describe('кактус', () => {
  it('стоїть на місці всю серію, у різних серіях — у різних місцях і в дозволених межах', () => {
    const g = game({ quiet: false, total: 5 })
    const places = new Set<string>()
    for (let n = 0; n < 50; n++) {
      const at = { ...g.s.cactus! }
      for (let i = 0; i < 60; i++) g.step()
      expect(g.s.cactus).toEqual(at)
      expect(at.x).toBeGreaterThanOrEqual(0.15 * FIELD_W)
      expect(at.x).toBeLessThanOrEqual(0.85 * FIELD_W)
      expect(at.y).toBeGreaterThanOrEqual(0.15 * FIELD_H)
      expect(at.y).toBeLessThanOrEqual(0.35 * FIELD_H)
      expect((FIELD_H - at.y - C.cactusR - C.balloonR(1)) / C.speedMax).toBeGreaterThanOrEqual(C.cactusMinS)
      places.add(JSON.stringify(at))
      g.scene.setActive(false)
      g.start()
    }
    expect(places.size).toBe(50)
  })

  it('шарик лопає об кактус рівно один раз; голка кактуса не помічає', () => {
    const g = game()
    g.s.cactus = { x: 200, y: 150 }
    g.put('left', 200, 260, 100)
    for (let i = 0; i < 90; i++) g.step({ right: { x: 200, y: 150 } })
    expect(g.results).toEqual([{ side: 'left', hand: null, assisted: false, failReason: 'cactus' }])
  })

  it.each([1, 10])('рівень %i: об кактус лопає не більше чверті шариків, решта його оминає', (level) => {
    let hits = 0
    for (let seed = 1; seed <= 12; seed++) {
      const g = game({ quiet: false, total: 40, seed, level })
      for (let i = 0; i < 30 * 200 && g.results.length < 40; i++) g.step()
      expect(g.results).toHaveLength(40)
      const cactus = g.results.filter((r) => r.failReason === 'cactus').length
      expect(cactus).toBeLessThanOrEqual(10)
      hits += cactus
    }
    expect(hits).toBeGreaterThan(12)
  })
})

describe('політ', () => {
  it('свій бік, не більше трьох поспіль, порівну, обмежена кількість одночасно', () => {
    const g = game({ quiet: false, total: 200, level: 6 })
    // Checked once after the loop: an expect() per balloon and frame is slow enough to time out on CI
    const seen = new Set<Balloon>()
    const outside: Balloon[] = []
    let maxCount = 0
    for (let i = 0; i < 30 * 1000 && g.results.length < 200; i++) {
      g.step()
      maxCount = Math.max(maxCount, g.s.balloons.length)
      for (const b of g.s.balloons) {
        seen.add(b)
        const inside = b.side === 'left' ? b.x - b.r >= 0 && b.x + b.r <= FIELD_W / 2 : b.x - b.r >= FIELD_W / 2 && b.x + b.r <= FIELD_W
        if (!inside) outside.push({ ...b })
      }
    }
    expect(g.results).toHaveLength(200)
    expect(maxCount).toBeLessThanOrEqual(C.maxBalloons(6))
    expect(outside).toEqual([])
    const sides = [...seen].map((b) => b.side[0]).join('')
    expect(sides).toHaveLength(200)
    expect(sides).not.toMatch(/l{4}|r{4}/)
    expect(Math.abs(g.s.sideCount.left - g.s.sideCount.right)).toBeLessThanOrEqual(2)
  })

  it('на рівні 1 політ триває 7–10 с', () => {
    const g = game()
    const b = g.put('left', 200, FIELD_H + 46, C.speed0(1))
    while (g.results.length === 0) g.step()
    expect(b.age).toBeGreaterThan(7)
    expect(b.age).toBeLessThan(10)
  })
})

describe('серія', () => {
  const W = 1280
  const H = 720
  /** Points of a hand whose index fingertip is at the given place of the field */
  const handAt = (p: Point, closed = false) => {
    const tip = screen(p)
    const at = syntheticHand({ W, H, size: 140, cx: 0.5, cy: 0.5, flex: closed ? { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1 } : {} })
    const [dx, dy] = [1 - tip.x - at[8].x, tip.y - at[8].y]
    return at.map((q) => ({ x: q.x + dx, y: q.y + dy, z: q.z }))
  }

  function series(total: number, level = 1) {
    let emit: (f: HandFrame) => void = () => {}
    const ex = useExercise(
      EXERCISES.balloonPop,
      effectiveRanges(null),
      { ...DEFAULT_EXERCISE_SETTINGS, repetitionsPerSeries: total },
      { onFrame: (cb) => ((emit = cb), () => {}) },
      { startLevel: level },
    )
    const complete = vi.fn()
    ex.on('seriesComplete', complete)
    const scene = new BalloonPopScene(
      { onResult: (r) => ex.reportOutcome(r.hand !== null, { ...r, points: !r.assisted }) },
      seededRng(3),
    )
    scene.setLevel(level)
    ex.start()
    scene.setActive(true, ex.total.value)
    let i = 0
    const step = (h: Hands, closed = false) => {
      const left = h.left ? handAt(h.left, closed) : null
      const right = h.right ? handAt(h.right, closed) : null
      emit({
        landmarks: right ?? left, handedness: right ? 'Right' : left ? 'Left' : null,
        hands: { left, right }, width: W, height: H, timestamp: 1000 + i++ * DT * 1000, source: 'local',
      })
      scene.setHands(ex.feedback.value.hands, ex.uTime.value / 1000)
      scene.update(DT, input(ex.state.value))
    }
    return { ex, scene, inner: scene as unknown as Inner, complete, step }
  }
  const moveTo = (from: Point, to: Point | undefined): Point => {
    if (!to) return from
    const d = Math.hypot(to.x - from.x, to.y - from.y)
    const k = Math.min(1, 12 / (d || 1))
    return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k }
  }
  /** Each given hand goes to the lowest balloon that is its own or, for a single hand, to any */
  function play(g: ReturnType<typeof series>, used: Side[], closed = false) {
    const at: Record<Side, Point> = { left: { x: 200, y: 300 }, right: { x: 600, y: 300 } }
    for (let f = 0; f < 30 * 400 && g.ex.running.value; f++) {
      for (const side of used) {
        at[side] = moveTo(at[side], g.inner.balloons.find((b) => (used.length === 1 || b.side === side) && b.y < 420))
      }
      g.step(Object.fromEntries(used.map((side) => [side, at[side]])), closed)
    }
  }

  it.each([1, 9])('рівень %i: N шариків — рівно N повторень', (level) => {
    const g = series(12, level)
    for (let f = 0; f < 30 * 200 && g.ex.running.value; f++) g.step({ left: { x: 400, y: 0 } })
    expect(g.complete).toHaveBeenCalledTimes(1)
    expect(g.inner.launched).toBe(12)
    const report = g.ex.report()
    expect(report).toMatchObject({ exerciseId: 'balloonPop', attempts: 12, successes: 0, assistedCount: 0 })
    expect(report.sides!.left.attempts + report.sides!.right.attempts).toBe(12)
    expect(report.repetitions.every((r) => r.hand === null && r.failReason)).toBe(true)
    expect(g.ex.score.value).toBe(0)
  })

  it.each([['розкритою кистю', false], ['стиснутою кистю', true]])('двома руками, %s: бали і звіт для кожної руки', (_, closed) => {
    const g = series(16)
    play(g, ['left', 'right'], closed)
    expect(g.complete).toHaveBeenCalledTimes(1)
    const report = g.ex.report()
    const { left, right } = report.sides!
    expect(left.own + right.own).toBeGreaterThan(11)
    expect(left.assisted + right.assisted).toBe(0)
    for (const s of [left, right]) {
      expect(s.meanReachTimeS).toBeGreaterThan(0.5)
      expect(s.meanPathEfficiency).toBeGreaterThan(0.2)
      expect(s.meanPathEfficiency).toBeLessThanOrEqual(1)
    }
    expect(g.ex.score.value).toBeGreaterThan(0)
    expect(report.repetitions.find((r) => r.success)!.amplitude).toBeGreaterThan(0)
    expect(JSON.stringify(report)).not.toContain('outline')
  })

  it('однією рукою: чужі шарики — допомога, без балів і без підвищення рівня', () => {
    const g = series(16)
    play(g, ['right'])
    expect(g.complete).toHaveBeenCalledTimes(1)
    const { left, right } = g.ex.report().sides!
    expect(left.own).toBe(0)
    expect(left.assisted).toBeGreaterThan(2)
    expect(right.assisted).toBe(0)
    expect(right.own).toBeGreaterThan(2)
    expect(g.ex.report().successes).toBe(left.assisted + right.own)

    const h = series(30)
    h.step({ right: { x: 600, y: 300 } })
    for (let i = 0; i < 4; i++) h.ex.reportOutcome(true, { side: 'left', hand: 'right', assisted: true, points: false })
    expect([h.ex.score.value, h.ex.level.value]).toEqual([0, 1])
    h.ex.reportOutcome(true, { side: 'right', hand: 'right', assisted: false })
    h.ex.reportOutcome(true, { side: 'right', hand: 'right', assisted: false })
    expect(h.ex.score.value).toBeGreaterThan(0)
    expect(h.ex.level.value).toBe(2)
  })

  it('зникнення однієї руки не ставить паузу, обох довше за tLost — ставить', () => {
    const g = series(30)
    const both = { left: { x: 200, y: 300 }, right: { x: 600, y: 300 } }
    for (let i = 0; i < 10; i++) g.step(both)
    for (let i = 0; i < 90; i++) g.step({ left: both.left })
    expect(g.ex.state.value).toBe('Waiting')
    expect(g.ex.feedback.value.hands).toMatchObject({ left: { tip: {} }, right: null })
    for (let i = 0; i < 20; i++) g.step({})
    expect(g.ex.state.value).toBe('Waiting')
    for (let i = 0; i < 20; i++) g.step({})
    expect(g.ex.state.value).toBe('Paused')
    const y = g.inner.balloons.map((b) => b.y)
    for (let i = 0; i < 20; i++) g.step({})
    expect(g.inner.balloons.map((b) => b.y)).toEqual(y)
    g.step({ right: both.right })
    expect(g.ex.state.value).toBe('Waiting')
  })

  it('кожна рука має свій фільтр; після втрати кисті старе положення не згладжується', () => {
    const engine = new ExerciseEngine(EXERCISES.balloonPop, effectiveRanges(null), { settings: DEFAULT_EXERCISE_SETTINGS, startLevel: 1 })
    let t = 0
    const run = (left: Point | null, right: Point | null) =>
      engine.process({
        landmarks: null, handedness: null, width: W, height: H, timestamp: (t += 33), source: 'local',
        hands: { left: left && handAt(left), right: right && handAt(right) },
      }).feedback.hands!
    const a = { x: 100, y: 100 }
    const b = { x: 700, y: 400 }
    for (let i = 0; i < 10; i++) run(a, b)
    const still = run(a, b)
    expect(toField(still.left!.tip).x).toBeCloseTo(a.x, 3)
    expect(toField(still.right!.tip).x).toBeCloseTo(b.x, 3)
    run(null, b)
    expect(toField(run(b, b).left!.tip).x).toBeCloseTo(b.x, 3)
  })
})
