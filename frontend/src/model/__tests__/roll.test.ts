import { describe, expect, it } from 'vitest'
import { checkRoll } from '@/dev/rollCheck'
import { seededRng, syntheticHand } from '@/dev/syntheticHand'
import { toIsotropic, type Vec3 } from '@/model/coords'
import { knuckleProjection, RollTracker } from '@/model/roll'
import type { HandFrame } from '@/types/landmarks'

const [W, H] = [1280, 720]
const rad = (deg: number) => (deg * Math.PI) / 180
const hand = (deg: number, mirror = false, noise = 0, rng?: () => number) =>
  syntheticHand({ W, H, size: 140, cy: 0.5, rotation: rad(deg), mirror, noise, rng })
const points = (deg: number, mirror = false) => toIsotropic(hand(deg, mirror), W, H)

describe('кут повороту кисті', () => {
  it.each([['права', false, 1], ['ліва', true, -1]] as const)('%s рука: поворот на відомий кут', (_, mirror, sign) => {
    for (const deg of [-60, -20, 20, 48, 90]) {
      const tracker = new RollTracker()
      const rest = tracker.update(points(80, mirror)).angle!
      const turned = tracker.update(points(80 + deg, mirror)).angle!
      expect(turned - rest).toBeCloseTo(sign * rad(deg), 6)
    }
  })

  it('великий палець угорі — близько нуля', () => {
    const P = points(0)
    P[5] = { x: 600, y: 300, z: 0 }
    P[17] = { x: 600, y: 400, z: 0 }
    expect(new RollTracker().update(P).angle).toBeCloseTo(0)
  })

  it('перехід через 180° без стрибка, в обидва боки', () => {
    const tracker = new RollTracker()
    const start = tracker.update(points(0)).angle!
    let prev = start
    for (let deg = 10; deg <= 400; deg += 10) {
      const a = tracker.update(points(deg)).angle!
      expect(a - prev).toBeCloseTo(rad(10), 6)
      prev = a
    }
    for (let deg = 390; deg >= 0; deg -= 10) prev = tracker.update(points(deg)).angle!
    expect(prev).toBeCloseTo(start, 6)
  })

  it('коротка проєкція не змінює значення', () => {
    const tracker = new RollTracker()
    const edgeOn = (P: Vec3[]) => {
      // the knuckle line points at the camera, its remainder in the image has another direction
      P[17] = { x: P[5].x + 5, y: P[5].y - 5, z: P[5].z + 100 }
      return P
    }
    expect(tracker.update(edgeOn(points(0)))).toEqual({ angle: null, reliable: false })
    const { angle } = tracker.update(points(30))
    expect(knuckleProjection(edgeOn(points(30)))).toBeLessThan(0.1)
    expect(tracker.update(edgeOn(points(30)))).toEqual({ angle, reliable: false })
    expect(tracker.update(points(40)).angle! - angle!).toBeCloseTo(rad(10), 6)
  })
})

describe('перевірка запису', () => {
  /** 5 s without movement, then 5 turns there and back of 4 s each */
  const recording = (over: { noise?: number; missing?: (i: number) => boolean; mirror?: boolean } = {}): HandFrame[] => {
    const rng = seededRng(1)
    return Array.from({ length: 25 * 30 + 1 }, (_, i) => {
      const t = i / 30
      const turn = t < 5 ? 0 : (1 - Math.cos(((t - 5) * Math.PI) / 2)) / 2
      return {
        landmarks: over.missing?.(i) ? null : hand(80 + 50 * turn, over.mirror, over.noise ?? 0.5, rng),
        handedness: over.mirror ? 'Left' : 'Right',
        width: W, height: H, timestamp: 1000 + t * 1000, source: 'local',
      }
    })
  }

  it('час до появи кисті не рахується; пауза кадрів і замало поворотів — повторити запис', () => {
    const good = recording()
    const empty = good.slice(0, 300).map((f) => ({ ...f, landmarks: null, handedness: null }))
    const late = [...empty, ...good.map((f) => ({ ...f, timestamp: f.timestamp + 10_000 }))]
    const r = checkRoll(late, 'Right')
    expect(r).toMatchObject({ accepted: true, handPct: 100, turns: 5 })
    expect(r.leadS).toBeCloseTo(10)
    expect(checkRoll(good.slice(0, 500), 'Right')).toMatchObject({ accepted: false, problems: ['fewTurns'] })
    const stalled = good.map((f, i) => (i < 400 ? f : { ...f, timestamp: f.timestamp + 2000 }))
    expect(checkRoll(stalled, 'Right')).toMatchObject({ accepted: false, problems: ['stalled'] })
  })

  it.each([['Right', false], ['Left', true]] as const)('%s: добрий запис прийнято, розмах і кількість поворотів відомі', (label, mirror) => {
    const r = checkRoll(recording({ mirror }), label)
    expect(r).toMatchObject({ accepted: true, handPct: 100, reliablePct: 100, labelPct: 100, turns: 5, longestGapS: 0 })
    expect(r.turnRangeDeg).toBeGreaterThan(44)
    expect(r.turnRangeDeg).toBeLessThan(52)
    expect(r.stillRangeDeg).toBeLessThan(2)
    expect(r.fps).toBeCloseTo(30)
  })

  it('кисть часто губиться або тремтить кут — не прийнято', () => {
    const lost = checkRoll(recording({ missing: (i) => i % 100 < 15 }), 'Right')
    expect(lost.accepted).toBe(false)
    expect(lost.handPct).toBeLessThan(90)
    expect(lost.longestGapS).toBeCloseTo(16 / 30, 1)
    const shaky = checkRoll(recording({ noise: 25 }), 'Right')
    expect(shaky.stillRangeDeg).toBeGreaterThan(5)
    expect(shaky.accepted).toBe(false)
  })

  it('порожній запис і запис без кисті не прийнято', () => {
    expect(checkRoll([]).accepted).toBe(false)
    expect(checkRoll(recording({ missing: () => true }))).toMatchObject({ accepted: false, handPct: 0, stillRangeDeg: null, turnRangeDeg: null, turns: 0 })
  })
})
