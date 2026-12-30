import { describe, expect, it, vi } from 'vitest'
import { useExercise } from '@/composables/useExercise'
import { seededRng, syntheticHand } from '@/dev/syntheticHand'
import { effectiveRanges } from '@/exercises/calibration'
import { DEFAULT_EXERCISE_SETTINGS, EXERCISES } from '@/exercises/definitions'
import type { SceneInput } from '@/games/common'
import { advance, FIELD_H, FIELD_W, FRUITS_CONFIG as C, FruitsScene, toField, type Flying } from '@/games/fruits'
import { segmentHit, speed, type Point } from '@/games/slice'
import type { HandFrame } from '@/types/landmarks'

const DT = 1 / 30
const input = (state: SceneInput['state'] = 'Waiting'): SceneInput => ({ u: 0, state, thetaG: 1, thetaR: 0, handPos: null })
/** Field → screen fractions of the palm centre */
const screen = (p: Point): Point => ({ x: 0.25 + p.x / FIELD_W / 2, y: 0.25 + p.y / FIELD_H / 2 })

interface Inner {
  objects: Flying[]
  help: boolean
  launched: number
}

function game(total = 1000, seed = 1, level = 1) {
  const log: string[] = []
  const scene = new FruitsScene(
    {
      onCut: (assisted, combo) => assisted.forEach((a) => log.push(`${a ? 'assisted' : 'cut'}${combo ? '+' : ''}`)),
      onMiss: () => log.push('miss'),
      onBomb: () => log.push('bomb'),
      onBombLaunch: () => log.push('launch'),
      onHelp: (on) => log.push(on ? 'help' : 'alone'),
    },
    seededRng(seed),
  )
  scene.setLevel(level)
  scene.setActive(true, total)
  const s = scene as unknown as Inner
  let now = 0
  /** One camera frame and one render; the hand is given in field units */
  const step = (hand: Point | null = null, state: SceneInput['state'] = 'Waiting') => {
    now += DT
    scene.setHand(hand && screen(hand), now)
    scene.update(DT, input(state))
  }
  const put = (kind: Flying['kind'], x: number, y: number, vy = 0): Flying => {
    const o: Flying = { kind, x, cx: x, y, vx: 0, vy, g: 180, angle: 0, spin: 0, chute: null }
    s.objects.push(o)
    return o
  }
  const swing = (from: Point, to: Point) => {
    step(null)
    step(from)
    step(to)
  }
  const fruits = () => s.objects.filter((o) => o.kind !== 'bomb')
  const bombs = () => s.objects.filter((o) => o.kind === 'bomb')
  /** Cuts a fruit without touching anything else */
  const cutOne = (o: Flying) => {
    step(null)
    step({ x: o.x - 12, y: o.y - 25 })
    step({ x: o.x + 12, y: o.y - 25 })
  }
  return { log, scene, s, step, put, swing, fruits, bombs, cutOne }
}
const count = (log: string[], ...types: string[]) => log.filter((l) => types.includes(l)).length

describe('перетин відрізка з колом', () => {
  it('відрізок крізь коло, повз нього, не доходить, починається всередині', () => {
    const c = { x: 50, y: 0 }
    expect(segmentHit({ x: 0, y: 0 }, { x: 100, y: 0 }, c, 10)).toBeCloseTo(0.4)
    expect(segmentHit({ x: 0, y: 11 }, { x: 100, y: 11 }, c, 10)).toBeNull()
    expect(segmentHit({ x: 0, y: 0 }, { x: 30, y: 0 }, c, 10)).toBeNull()
    expect(segmentHit({ x: 100, y: 0 }, { x: 200, y: 0 }, c, 10)).toBeNull()
    expect(segmentHit({ x: 45, y: 0 }, { x: 45, y: 0 }, c, 10)).toBe(0)
    expect(segmentHit({ x: 0, y: 0 }, { x: 0, y: 0 }, c, 10)).toBeNull()
  })
  it('швидкість', () => {
    expect(speed({ x: 0, y: 0 }, { x: 3, y: 4 }, 0.1)).toBeCloseTo(50)
    expect(speed({ x: 0, y: 0 }, { x: 3, y: 4 }, 0)).toBe(0)
  })
})

describe('розріз', () => {
  it('швидкий рух крізь фрукт між двома кадрами', () => {
    const g = game()
    g.put('apple', 400, 250)
    g.swing({ x: 200, y: 250 }, { x: 600, y: 250 })
    expect(g.log).toEqual(['cut'])
    expect(g.fruits()).toHaveLength(0)
  })

  it('нерухома і повільна рука нічого не розрізає — ні фрукт, ні бомбу', () => {
    const g = game()
    g.put('apple', 400, 250)
    g.put('bomb', 200, 250)
    for (let i = 0; i < 10; i++) g.step({ x: 400, y: 250 })
    g.step(null)
    for (let i = 0; i < 10; i++) g.step({ x: 200, y: 250 })
    g.step(null)
    // 200 units/s
    for (let i = 0; i < 15; i++) g.step({ x: 360 + i * 200 * DT, y: 260 })
    expect(count(g.log, 'cut', 'bomb')).toBe(0)
  })

  it('після втрати кисті відрізка немає; після довгої перерви між кадрами — теж', () => {
    const g = game()
    g.put('apple', 400, 250)
    g.step({ x: 200, y: 250 })
    g.step(null)
    g.step({ x: 600, y: 250 })
    g.scene.setHand(screen({ x: 200, y: 250 }), 100)
    g.scene.setHand(screen({ x: 600, y: 250 }), 101)
    expect(g.log).toEqual([])
  })

  it('один рух крізь два фрукти — два результати; наступний у тому ж русі — теж серія', () => {
    const g = game()
    g.put('apple', 300, 250)
    g.put('lemon', 500, 250)
    g.put('plum', 700, 250)
    g.swing({ x: 200, y: 250 }, { x: 600, y: 250 })
    expect(g.log).toEqual(['cut+', 'cut+'])
    g.step({ x: 780, y: 250 })
    expect(g.log).toEqual(['cut+', 'cut+', 'cut+'])
  })

  it('середня половина кадру дістає до всіх країв поля', () => {
    expect(toField({ x: 0.25, y: 0.25 })).toEqual({ x: 0, y: 0 })
    expect(toField({ x: 0.75, y: 0.75 })).toEqual({ x: FIELD_W, y: FIELD_H })
    expect(toField({ x: 0.9, y: 0.1 })).toEqual({ x: FIELD_W, y: 0 })
  })
})

describe('бомба', () => {
  it('розріз закінчує гру рівно один раз; фрукт перед бомбою зараховано, за нею — ні', () => {
    const g = game()
    g.put('apple', 200, 250)
    g.put('bomb', 400, 250)
    g.put('lemon', 600, 250)
    g.swing({ x: 100, y: 250 }, { x: 700, y: 250 })
    g.swing({ x: 700, y: 250 }, { x: 100, y: 250 })
    expect(g.log).toEqual(['cut', 'bomb'])
  })

  it('бомба, що впала, — не пропуск', () => {
    const g = game()
    g.put('bomb', 400, 480, 200)
    for (let i = 0; i < 30; i++) g.step()
    expect(g.bombs()).toHaveLength(0)
    expect(g.log).toEqual([])
  })

  it('після паузи все стоїть на місці, а бомбу секунду не можна розрізати', () => {
    const g = game()
    const bomb = g.put('bomb', 400, 100)
    for (let i = 0; i < 60; i++) g.step(null, 'Paused')
    expect(bomb.y).toBe(100)
    g.swing({ x: 200, y: 100 }, { x: 600, y: 100 })
    expect(g.log).toEqual([])
    for (let i = 0; i < C.resumeSafeS / DT; i++) g.step()
    bomb.y = 100
    bomb.vy = 0
    g.swing({ x: 200, y: 100 }, { x: 600, y: 100 })
    expect(g.log).toEqual(['bomb'])
  })

  it.each([1, 5, 10])('рівень %i: перші bombFree фруктів без бомб, не більше однієї бомби, фрукти завжди окремо від неї', (level) => {
    let bombs = 0
    let closest = Infinity
    // collected first: an assertion in every frame is slow
    let firstBomb = Infinity
    let mostBombs = 0
    let mostFruits = 0
    let edge = Infinity
    for (let seed = 1; seed <= 12; seed++) {
      const g = game(1000, seed, level)
      for (let f = 0; f < 30 * 100; f++) {
        const before = count(g.log, 'launch')
        g.step()
        if (count(g.log, 'launch') > before) firstBomb = Math.min(firstBomb, g.s.launched)
        mostBombs = Math.max(mostBombs, g.bombs().length)
        mostFruits = Math.max(mostFruits, g.fruits().length)
        for (const o of g.s.objects) edge = Math.min(edge, o.x, FIELD_W - o.x)
        for (const b of g.bombs()) for (const o of g.fruits()) closest = Math.min(closest, Math.hypot(b.x - o.x, b.y - o.y))
        // now and then the patient cuts everything, so that the helper goes away
        if (f % 900 > 300) for (const o of g.fruits()) if (o.y < 300 && !g.bombs().length) g.cutOne(o)
      }
      bombs += count(g.log, 'launch')
    }
    expect(bombs).toBeGreaterThanOrEqual(20)
    expect(firstBomb).toBeGreaterThanOrEqual(C.bombFree)
    expect(mostBombs).toBe(1)
    expect(mostFruits).toBeLessThanOrEqual(C.maxFruits(level))
    expect(edge).toBeGreaterThan(C.fruitR)
    // the zones of a cut never overlap
    expect(closest).toBeGreaterThan(C.fruitR * (C.fruitHit + C.bombHit))
  })
})

describe('помічник', () => {
  /** Game with the helper on: three fruits have just fallen */
  const helped = () => {
    const g = game()
    for (const x of [200, 400, 600]) g.put('apple', x, 530, 300)
    return g
  }

  it('вмикається після 3 пропусків із 6, а не після 2', () => {
    const g = game()
    for (const x of [100, 700]) g.put('apple', x, 530, 300)
    g.step()
    g.step()
    expect(g.log).toEqual(['miss', 'miss'])
    // four cuts — the first miss is still among the last six
    for (let i = 0; i < 4; i++) g.cutOne(g.put('plum', 400, 200))
    expect(g.s.help).toBe(false)
    g.put('apple', 100, 530, 300)
    g.step()
    g.step()
    expect(g.s.help).toBe(false)
    g.put('apple', 100, 530, 300)
    g.put('apple', 700, 530, 300)
    g.step()
    g.step()
    expect(g.log.at(-1)).toBe('help')
  })

  it('фрукт у повітрі отримує парашут, швидкість змінюється плавно до chuteSpeed; бомба — ні', () => {
    const g = helped()
    const falling = g.put('orange', 150, 60, 250)
    const rising = g.put('lemon', 650, 300, -200)
    const bomb = g.put('bomb', 400, 100, -10)
    let prev = falling.vy
    for (let i = 0; i < 15; i++) {
      g.step()
      expect(Math.abs(falling.vy - prev)).toBeLessThan(45)
      prev = falling.vy
    }
    expect(g.s.help).toBe(true)
    expect(falling.chute).not.toBeNull()
    expect(falling.vy).toBeCloseTo(C.chuteSpeed)
    expect(rising.chute).toBeNull()
    for (let i = 0; i < 40; i++) g.step()
    expect(rising.chute).not.toBeNull()
    expect(bomb.chute).toBeNull()
  })

  it('нові бомби не вилітають, фруктів не більше двох і рідше', () => {
    const g = game(1000, 3, 10)
    for (const x of [200, 400, 600]) g.put('apple', x, 530, 300)
    g.s.launched = C.bombFree
    const at: number[] = []
    for (let i = 0; i < 30 * 120; i++) {
      const before = g.s.launched
      g.step()
      if (g.s.launched > before && g.s.help) at.push(i * DT)
      if (i > 3) expect(g.fruits().length).toBeLessThanOrEqual(C.helpMaxFruits)
    }
    expect(count(g.log, 'help')).toBe(1)
    expect(count(g.log, 'launch')).toBe(0)
    expect(at.length).toBeGreaterThan(10)
    for (let i = 2; i < at.length; i++) expect(at[i] - at[i - 1]).toBeGreaterThan(C.helpInterval - 2 * DT)
  })

  it('вимикається після 5 розрізаних поспіль, відкриті парашути лишаються', () => {
    const g = helped()
    const slow = g.put('orange', 700, 20, 10)
    for (let i = 0; i < 10; i++) g.step()
    for (let i = 0; i < C.helpStreak - 1; i++) g.cutOne(g.put('plum', 200, 200, -100))
    expect(g.s.help).toBe(true)
    g.cutOne(g.put('plum', 200, 200, -100))
    expect(g.log.at(-1)).toBe('alone')
    for (let i = 0; i < 10; i++) g.step()
    expect(slow.chute).not.toBeNull()
    expect(slow.vy).toBeCloseTo(C.chuteSpeed)
    // the window starts over: one more miss does not switch it on again
    g.put('apple', 100, 530, 300)
    g.step()
    g.step()
    expect(g.s.help).toBe(false)
  })

  it('фрукт під парашутом — розріз з допомогою, без парашута — звичайний', () => {
    const g = helped()
    const slow = g.put('orange', 700, 100, 10)
    for (let i = 0; i < 10; i++) g.step()
    g.cutOne(slow)
    g.cutOne(g.put('plum', 200, 200, -150))
    expect(g.log.slice(-2)).toEqual(['assisted', 'cut'])
  })
})

describe('політ', () => {
  it('фрукт піднімається до 60–85 % висоти поля приблизно за 4 с польоту', () => {
    for (let seed = 1; seed < 20; seed++) {
      const g = game(1, seed)
      let top = FIELD_H
      let frames = 0
      for (let i = 0; i < 300; i++) {
        g.step()
        for (const o of g.fruits()) {
          top = Math.min(top, o.y)
          frames++
        }
      }
      expect(1 - top / FIELD_H).toBeGreaterThan(C.peak.min - 0.01)
      expect(1 - top / FIELD_H).toBeLessThan(C.peak.max + 0.01)
      expect(frames * DT).toBeGreaterThan(3.5)
      expect(frames * DT).toBeLessThan(5)
    }
  })

  it('під парашутом 400 одиниць — приблизно за 7 с', () => {
    const o: Flying = { kind: 'plum', x: 400, cx: 400, y: 100, vx: 80, vy: 0, g: 180, angle: 0, spin: 1, chute: { t: 0, v0: 0 } }
    let time = 0
    for (; o.y < 500; time += DT) advance(o, DT)
    expect(time).toBeGreaterThan(6)
    expect(time).toBeLessThan(8)
  })
})

describe('серія', () => {
  /** The exercise with the scene and a synthetic hand; the results come from the game */
  function series(total: number, level = 1) {
    let emit: (f: HandFrame) => void = () => {}
    const ex = useExercise(
      EXERCISES.fruits,
      effectiveRanges(null),
      { ...DEFAULT_EXERCISE_SETTINGS, repetitionsPerSeries: total },
      { onFrame: (cb) => ((emit = cb), () => {}) },
      { startLevel: level },
    )
    const complete = vi.fn()
    ex.on('seriesComplete', complete)
    const scene = new FruitsScene(
      {
        onCut: (assisted) => assisted.forEach((a) => ex.reportOutcome(true, { assisted: a })),
        onMiss: () => ex.reportOutcome(false, { assisted: false }),
        onBomb: () => ex.finish('bomb'),
        onHelp: (on) => ex.setHelper(on),
      },
      seededRng(5),
    )
    scene.setLevel(level)
    ex.setPlayingHand('right')
    ex.start()
    scene.setActive(true, ex.total.value)
    let i = 0
    /** @param move 0..1 — range of the hand movement */
    const step = (move: number) => {
      const s = i++ * DT
      emit({
        landmarks: syntheticHand({ W: 640, H: 480, size: 80, cx: 0.5 + 0.24 * move * Math.sin(s * 4), cy: 0.63 + 0.2 * move * Math.sin(s * 2.3) }),
        handedness: 'Right',
        width: 640,
        height: 480,
        timestamp: 1000 + s * 1000,
        source: 'local',
      })
      scene.setHand(ex.feedback.value.handPos, ex.uTime.value / 1000)
      scene.update(DT, input(ex.state.value))
    }
    return { ex, scene, complete, step, inner: scene as unknown as Inner }
  }

  it.each([1, 9])('рівень %i: N фруктів — рівно N повторень', (level) => {
    const { ex, complete, step, inner } = series(12, level)
    let most = 0
    for (let f = 0; f < 30 * 300 && ex.running.value; f++) {
      step(0)
      most = Math.max(most, inner.objects.length)
    }
    if (level === 9) expect(most).toBeGreaterThan(1)
    expect(complete).toHaveBeenCalledTimes(1)
    expect(inner.launched).toBe(12)
    expect(ex.report()).toMatchObject({ attempts: 12, successes: 0, assistedCount: 0, endReason: 'completed', playingHand: 'right' })
    // three misses switch the helper on, it stays until the end
    expect(ex.report().helperShare).toBeGreaterThan(50)
  })

  it('бомба закінчує серію один раз, звіт містить причину', () => {
    const { ex, scene, complete, step, inner } = series(30)
    for (let f = 0; f < 30 * 60 && ex.repetitions.value < 2; f++) step(1)
    inner.objects = [{ kind: 'bomb', x: 400, cx: 400, y: 100, vx: 0, vy: 0, g: 0, angle: 0, spin: 0, chute: null }]
    const at = ex.uTime.value / 1000
    for (let i = 1; i < 5; i++) scene.setHand(screen({ x: i % 2 ? 100 : 700, y: 100 }), at + i * 0.1)
    expect(complete).toHaveBeenCalledTimes(1)
    const report = ex.report()
    expect(report).toMatchObject({ attempts: 2, endReason: 'bomb', exerciseId: 'fruits' })
    expect(report.repetitions[0].amplitude!).toBeGreaterThan(0.1)
    expect(report.repetitions[0].amplitudeY!).toBeGreaterThan(0.05)
    expect(ex.score.value).toBeGreaterThanOrEqual(0)
  })

  it('кнопка «Завершити» — stopped', () => {
    const { ex } = series(30)
    ex.finish()
    expect(ex.report().endReason).toBe('stopped')
  })

  it('два фрукти одним рухом: однакова амплітуда; розріз з помічником не підвищує рівень', () => {
    const { ex, step } = series(30)
    for (let i = 0; i < 20; i++) step(1)
    for (let i = 0; i < 4; i++) ex.reportOutcome(true, { assisted: true })
    expect(ex.level.value).toBe(1)
    const [a, b] = ex.report().repetitions
    expect(a.amplitude!).toBeGreaterThan(0.1)
    expect(b).toMatchObject({ amplitude: a.amplitude, amplitudeY: a.amplitudeY, assisted: true })
    ex.reportOutcome(true, { assisted: false })
    ex.reportOutcome(true, { assisted: false })
    expect(ex.level.value).toBe(2)
  })
})
