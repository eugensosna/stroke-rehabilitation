import { describe, expect, it } from 'vitest'
import type { SceneInput } from '@/games/common'
import { WATER_CONFIG as C, WaterScene, type Glass, type GlassResult } from '@/games/water'

const DT = 1 / 60
const input = (u: number, state: SceneInput['state'] = 'Waiting'): SceneInput => ({ u, state, thetaG: 0.5, thetaR: 0.2, handPos: null })

interface Inner {
  glass: Glass
  flowing: boolean
  phase: string
}

/** @param marks 0..1 — where in its range the mark of each glass is */
function game(total = 10, mark = 0.5, level = 1) {
  const results: GlassResult[] = []
  const tones: number[] = []
  let ready = 0
  const scene = new WaterScene({ onResult: (r) => results.push(r), onReady: () => ready++, onPour: (hz) => tones.push(hz) }, () => mark)
  const s = scene as unknown as Inner
  scene.setLevel(level)
  scene.setHand(true)
  scene.setActive(true, total)
  const run = (seconds: number, u: number | ((i: number) => number), state?: SceneInput['state']) => {
    for (let i = 0; i < Math.round(seconds / DT); i++) scene.update(DT, input(typeof u === 'number' ? u : u(i), state))
  }
  /** Tilt until the level is `over` above the mark */
  const fillTo = (over: number) => {
    for (let i = 0; i < 6000 && s.glass.level < s.glass.mark + over && s.phase === 'pour'; i++) scene.update(DT, input(0.7))
  }
  /** One glass from the starting position to its result; the next glass is waiting */
  const pour = (over: number) => {
    run(0.1, 0)
    fillTo(over)
    run(1, 0)
    run(C.resultS + 0.1, 0.3)
  }
  return { scene, s, results, tones, run, fillTo, pour, ready: () => ready }
}

describe('вода', () => {
  it('нижче за поріг не тече, вище — тече тим сильніше, чим більший нахил', () => {
    const { s, run } = game()
    run(3, 0)
    run(3, C.uFlow - 0.01)
    expect(s.glass.level).toBe(0)
    run(1, 0.7)
    const half = s.glass.level
    expect(half).toBeCloseTo(C.qMax(1) / 2, 3)
    run(1, 1)
    expect(s.glass.level - half).toBeCloseTo(C.qMax(1), 3)
  })

  it('тремтіння біля порога не вмикає і не вимикає струмінь', () => {
    const { s, run } = game()
    run(0.1, 0)
    run(0.2, 0.45)
    run(2, (i) => C.uFlow + (i % 2 ? 0.05 : -0.05))
    expect(s.flowing).toBe(true)
    expect(s.glass.pours).toBe(1)
    run(0.1, C.uFlow - C.hFlow - 0.01)
    expect(s.flowing).toBe(false)
    run(2, (i) => C.uFlow - 0.04 + (i % 2 ? 0.03 : -0.03))
    expect(s.glass.pours).toBe(1)
  })

  it('втрата кисті й пауза зупиняють струмінь, рівень води зберігається', () => {
    const { scene, s, run, results } = game()
    run(0.1, 0)
    run(1, 1)
    const { level } = s.glass
    scene.setHand(false)
    expect(s.flowing).toBe(false)
    run(5, 1)
    scene.setHand(true)
    run(5, 1, 'Paused')
    expect(s.glass.level).toBe(level)
    run(0.5, 1)
    expect(s.glass.level).toBeGreaterThan(level)
    expect(results).toEqual([])
  })

  it('звук: тон кожні 0,2 с, вищий із рівнем води', () => {
    const { tones, run } = game()
    run(0.1, 0)
    run(2, 1)
    expect(tones.length).toBeGreaterThanOrEqual(9)
    expect(tones.length).toBeLessThanOrEqual(11)
    expect(tones[0]).toBeGreaterThanOrEqual(300)
    expect(tones).toEqual([...tones].sort((a, b) => a - b))
  })
})

describe('результат', () => {
  it('рівень у смузі й глечик вертикально — успіх рівно один раз', () => {
    const { results, run, fillTo, s } = game()
    run(0.1, 0)
    fillTo(0)
    run(0.5, 0.25)
    run(C.settleS - 0.1, 0)
    expect(results).toEqual([])
    run(0.2, 0)
    expect(results).toHaveLength(1)
    expect(results[0]).toMatchObject({ success: true, assisted: false, pourCount: 1 })
    expect(results[0].fillError).toBeCloseTo(0, 1)
    run(10, 0)
    expect(results).toHaveLength(1)
    expect(s.glass.level).toBe(0)
  })

  it('вище за смугу — неуспіх, відхилення додатне', () => {
    const { results, run, fillTo } = game()
    run(0.1, 0)
    fillTo(1)
    expect(results).toHaveLength(1)
    expect(results[0].success).toBe(false)
    expect(results[0].fillError).toBeGreaterThan(C.tol(1))
    expect(results[0].fillError).toBeLessThan(C.tol(1) + 0.01)
  })

  it('недолито — спроба триває, доливання працює', () => {
    const { results, run, fillTo } = game()
    run(0.1, 0)
    fillTo(-0.3)
    run(30, 0)
    expect(results).toEqual([])
    fillTo(-0.05)
    run(1, 0)
    expect(results).toEqual([expect.objectContaining({ success: true, pourCount: 2 })])
    expect(results[0].fillError).toBeLessThan(0)
  })

  it('нова склянка не наповнюється, доки кисть не у вихідному положенні', () => {
    const { s, run, fillTo, ready } = game()
    run(3, 1)
    expect(s.glass.level).toBe(0)
    expect(ready()).toBe(0)
    run(0.1, 0)
    expect(ready()).toBe(1)
    fillTo(1)
    // still tilted after the overfilled glass
    run(C.resultS + 5, 1)
    expect(s.phase).toBe('rest')
    expect(s.glass.level).toBe(0)
    run(0.1, 0)
    run(0.5, 1)
    expect(ready()).toBe(2)
    expect(s.glass.level).toBeGreaterThan(0)
  })

  it('після останньої склянки гра закінчується', () => {
    const { results, pour } = game(2)
    pour(0)
    pour(0)
    pour(0)
    expect(results).toHaveLength(2)
  })
})

describe('допомога', () => {
  it('вмикається після 2 перелитих поспіль, вимикається після 3 успішних поспіль', () => {
    const { s, results, pour } = game(20)
    pour(1)
    pour(0)
    pour(1)
    expect(s.glass.assisted).toBe(false)
    pour(1)
    expect(s.glass.assisted).toBe(true)
    expect(s.glass.tol).toBeCloseTo(C.tol(1) * C.helpTol)
    pour(0)
    pour(0)
    // an overfilled glass starts the count anew
    pour(1)
    for (let i = 0; i < C.helpOff; i++) {
      expect(s.glass.assisted).toBe(true)
      pour(0)
    }
    expect(s.glass.assisted).toBe(false)
    expect(results.map((r) => r.success && r.assisted)).toEqual([false, false, false, false, true, true, false, true, true, true])
  })

  it('біля позначки струмінь слабший', () => {
    const { s, run, fillTo, pour } = game(20)
    pour(1)
    pour(1)
    run(0.1, 0)
    run(0.5, 1)
    expect(s.glass.level).toBeCloseTo(C.qMax(1) * 0.5, 3)
    fillTo(-C.helpZone + 0.01)
    const from = s.glass.level
    run(0.5, 1)
    expect(s.glass.level - from).toBeCloseTo((C.qMax(1) * 0.5) / C.helpSlow, 3)
  })
})

it('рівень складності: смуга вужча, струмінь сильніший', () => {
  expect([C.tol(1), C.tol(10)].map((v) => +v.toFixed(3))).toEqual([0.1, 0.046])
  expect([C.qMax(1), C.qMax(10)].map((v) => +v.toFixed(3))).toEqual([0.2, 0.335])
  // the highest band stays within the glass
  expect(C.mark.max + C.tol(1) * C.helpTol).toBeLessThan(1)
})
