import { describe, expect, it } from 'vitest'
import { seededRng } from '@/dev/syntheticHand'
import type { SceneInput } from '@/games/common'
import { computerError, FIELD_H, foldY, TENNIS_CONFIG as C, TennisScene } from '@/games/tennis'

const DT = 1 / 60
const input = (state: SceneInput['state'] = 'Waiting'): SceneInput => ({ u: 0, state, thetaG: 1, thetaR: 0, handPos: null })

interface Inner {
  time: number
  phase: string
  ball: { x: number; y: number; vx: number; vy: number }
  handY: { value: number }
  compHits: number
  score: { patient: number; computer: number }
  timeToLine(): number
  toRange(y: number): number
}

/** Match with a point-like hand: its height from the height of the hit (0..1) and the time left before it */
function match(rng: () => number, hand: (y: number, left: number) => number | null, level = 1) {
  const log: string[] = []
  const scene = new TennisScene(
    {
      onHit: (assisted) => log.push(assisted ? 'assisted' : 'exact'),
      onMiss: () => log.push('miss'),
      onComputerHit: () => log.push('comp'),
      onPoint: () => log.push('point'),
      onWall: () => log.push('wall'),
    },
    rng,
  )
  const s = scene as unknown as Inner
  scene.setLevel(level)
  scene.setActive(true)
  const step = (state: SceneInput['state'] = 'Waiting') => {
    const flying = s.phase === 'toPatient'
    const left = flying ? s.timeToLine() : Infinity
    const y = flying ? s.toRange(foldY(s.ball.y, s.ball.vy * left)) : 0.5
    const h = hand(y, left)
    scene.setHand(h === null ? null : { top: h, bottom: h }, h ?? 0)
    scene.update(DT, input(state))
  }
  const run = (seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) step()
  }
  return { log, scene, s, step, run }
}
const only = (log: string[], ...types: string[]) => log.filter((l) => types.includes(l))
const PATIENT = ['exact', 'assisted', 'miss']

describe('допомога у грі', () => {
  it('рука веде ракетку — точні удари', () => {
    const { log, run } = match(seededRng(1), (y) => y)
    run(60)
    expect(only(log, ...PATIENT).length).toBeGreaterThan(5)
    expect(new Set(only(log, ...PATIENT))).toEqual(new Set(['exact']))
  })

  // jerk 0.5 s before the hit; the hand itself rests on the far side of the ball
  const jerk = (y: number, left: number) => (left > 0.42 && left < 0.55 ? y : y > 0.5 ? 0 : 1)

  it('рука дотягнулася і впала — удари з допомогою, ракетка їде до м\'яча без стрибка', () => {
    const { log, scene, s, step } = match(seededRng(2), jerk)
    let prev = scene.paddleY
    let biggest = 0
    for (let i = 0; i < 60 * 60; i++) {
      const left = s.phase === 'toPatient' ? s.timeToLine() : Infinity
      step()
      if (left < C.tMagnet) biggest = Math.max(biggest, Math.abs(scene.paddleY - prev))
      prev = scene.paddleY
      if (log.at(-1) === 'assisted') {
        log.push('checked')
        expect(Math.abs(scene.paddleY - s.ball.y)).toBeLessThan(C.paddleH(1) / 2 + C.ballR)
      }
    }
    expect(only(log, 'assisted').length).toBeGreaterThan(5)
    expect(only(log, 'miss')).toEqual([])
    // the whole way at most (350 units) takes about 15 frames
    expect(biggest).toBeLessThan(60)
  })

  it('нерухома рука далеко від м\'яча — пропуски', () => {
    let away = 0
    const { log, run } = match(seededRng(3), (y, left) => (left === Infinity ? away : left > 1.2 ? (away = y > 0.5 ? 0 : 1) : away))
    run(60)
    expect(only(log, ...PATIENT).length).toBeGreaterThan(5)
    expect(new Set(only(log, ...PATIENT))).toEqual(new Set(['miss']))
  })

  it('коротка втрата кисті не зупиняє м\'яч і не стирає рух', () => {
    const { log, run } = match(seededRng(2), (y, left) => (left < 0.3 ? null : jerk(y, left)))
    run(40)
    expect(only(log, 'assisted').length).toBeGreaterThan(3)
    expect(only(log, 'miss')).toEqual([])
  })

  it('пауза: обмін не рахується, м\'яч подається заново', () => {
    const { log, s, step, run } = match(seededRng(4), (y) => y)
    while (s.phase !== 'toPatient' || s.ball.x < 400) step()
    const before = only(log, ...PATIENT).length
    for (let i = 0; i < 120; i++) step('Paused')
    expect(s.phase).toBe('serve')
    run(C.serveDelay - 0.1)
    expect(s.phase).toBe('serve')
    run(0.2)
    expect(s.phase).toBe('toPatient')
    expect(only(log, ...PATIENT)).toHaveLength(before)
  })

  it('поза серією м\'яч не рухається', () => {
    const { log, scene, s, step } = match(seededRng(5), () => 0.5)
    scene.setActive(false)
    for (let i = 0; i < 300; i++) step()
    expect(s.phase).toBe('serve')
    expect(log).toEqual([])
  })
})

describe('комп\'ютер', () => {
  const generators: [string, () => () => number][] = [
    ['0', () => () => 0],
    ['0,5', () => () => 0.5],
    ['майже 1', () => () => 0.999999],
    ['почергово', () => { let i = 0; return () => (i++ % 2 ? 0.999999 : 0) }],
    ...Array.from({ length: 30 }, (_, i): [string, () => () => number] => [`seed ${i}`, () => seededRng(i)]),
  ]
  it.each(generators)('рівень 1, генератор %s: не більше 10 ударів у розіграші; після очка похибка скидається', (_, make) => {
    // different hit points on the paddle — different angles
    let i = 0
    const { log, s, step } = match(make(), (y, left) => (left === Infinity ? ((i += 0.37), 0.5) : y + 0.12 * Math.sin(i)))
    let hits = 0
    let points = 0
    let read = 0
    for (let f = 0; f < 60 * 240; f++) {
      step()
      for (; read < log.length; read++) {
        if (log[read] === 'comp') expect(++hits).toBeLessThanOrEqual(10)
        if (log[read] === 'point') points++
        if (log[read] === 'point' || log[read] === 'miss') hits = 0
      }
      if (s.phase === 'serve') expect(s.compHits).toBe(0)
    }
    expect(points).toBeGreaterThan(1)
    expect(s.score.patient).toBe(points)
  })

  it('похибка зростає до aMax', () => {
    const size = (n: number) => Math.abs(computerError(1, n, () => 0.5))
    expect(size(0)).toBeCloseTo(C.a0 * 0.8)
    expect(size(3)).toBeGreaterThan(size(2))
    expect(size(100)).toBeCloseTo(C.aMax * 0.8)
  })
})

describe('м\'яч', () => {
  it('відбиття від меж', () => {
    expect(foldY(250, 0)).toBe(250)
    expect(foldY(20, -20)).toBeCloseTo(2 * C.ballR)
    expect(foldY(FIELD_H - 20, 20)).toBeCloseTo(FIELD_H - 2 * C.ballR)
    for (let d = -3000; d < 3000; d += 77) {
      expect(foldY(100, d)).toBeGreaterThanOrEqual(C.ballR)
      expect(foldY(100, d)).toBeLessThanOrEqual(FIELD_H - C.ballR)
    }
  })

  it('кут не більший за maxAngle, рівні вище 10 не виходять за межі формул', () => {
    const { s, step } = match(seededRng(7), (y) => Math.min(1, y + 0.15), 40)
    for (let f = 0; f < 60 * 60; f++) {
      step()
      if (s.ball.vx !== 0) expect(Math.abs(s.ball.vy / s.ball.vx)).toBeLessThanOrEqual(Math.tan((C.maxAngle * Math.PI) / 180) + 1e-9)
    }
    expect(C.paddleH(40)).toBe(C.paddleH(10))
  })
})
