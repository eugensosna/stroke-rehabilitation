import { afterEach, describe, expect, it, vi } from 'vitest'
import { syntheticHand } from '@/dev/syntheticHand'
import { usePlayingHand } from '@/composables/usePlayingHand'
import type { Handedness, HandFrame, Landmark } from '@/types/landmarks'
import { HandSelector, withoutDuplicates, type DetectedHand } from '@/utils/handSelector'

const DETECT = 15
const SWITCH = 5
const POINTS: Landmark[] = [{ x: 0.5, y: 0.5, z: 0 }]

const setup = () => usePlayingHand({ detectFrames: DETECT, switchFrames: SWITCH })
type Playing = ReturnType<typeof setup>
const feed = (p: Playing, n: number, ...visibleHands: Handedness[]) => {
  for (let i = 0; i < n; i++) {
    const frame: HandFrame = {
      landmarks: visibleHands.length ? POINTS : null,
      handedness: visibleHands[0] ?? null,
      width: 640,
      height: 480,
      timestamp: i * 33,
      source: 'local',
      visibleHands,
    }
    p.handleFrame(frame)
  }
}

afterEach(() => vi.unstubAllGlobals())

describe('вибір руки', () => {
  it('стабільна мітка — рука визначена', () => {
    const p = setup()
    feed(p, DETECT - 1, 'Right')
    expect(p.hand.value).toBeNull()
    feed(p, 1, 'Right')
    expect(p.hand.value).toBe('right')
    expect(p.handedness.value).toBe('Right')
  })

  it('мітка, що стрибає, рахується спочатку', () => {
    const p = setup()
    feed(p, DETECT - 1, 'Right')
    feed(p, 1, 'Left')
    feed(p, DETECT - 1, 'Right')
    expect(p.hand.value).toBeNull()
  })

  it('дві кисті — не визначена, навіть якщо рішення вже було', () => {
    const p = setup()
    feed(p, 100, 'Right', 'Left')
    expect(p.hand.value).toBeNull()
    expect(p.bothVisible.value).toBe(true)
    feed(p, DETECT, 'Left')
    expect(p.hand.value).toBe('left')
    // a false detection for a moment changes nothing
    feed(p, SWITCH - 1, 'Left', 'Right')
    expect(p.hand.value).toBe('left')
    feed(p, 1, 'Left', 'Right')
    expect(p.hand.value).toBeNull()
  })

  it('під час серії не змінюється, перед наступною визначається знову', () => {
    const p = setup()
    feed(p, DETECT, 'Right')
    p.lock()
    feed(p, 100, 'Left')
    feed(p, 100, 'Left', 'Right')
    p.setChoice('left')
    expect(p.hand.value).toBe('right')
    p.unlock()
    expect(p.hand.value).toBeNull()
    feed(p, DETECT, 'Left')
    expect(p.hand.value).toBe('left')
  })

  it('ручний вибір важливіший за розпізнаний і зберігається', () => {
    const saved = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => saved.get(k) ?? null,
      setItem: (k: string, v: string) => saved.set(k, v),
    })
    const p = setup()
    feed(p, DETECT, 'Right')
    p.setChoice('left')
    feed(p, 100, 'Right')
    expect(p.hand.value).toBe('left')
    expect(setup().hand.value).toBe('left')
  })

  it('без localStorage працює', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => { throw new Error('blocked') },
      setItem: () => { throw new Error('blocked') },
    })
    const p = setup()
    p.setChoice('right')
    expect(p.hand.value).toBe('right')
  })
})

describe('фільтр руки', () => {
  const ASPECT = 640 / 480
  const hand = (handedness: Handedness, cx: number): DetectedHand => ({
    landmarks: syntheticHand({ W: 640, H: 480, size: 80, cx }),
    handedness,
  })

  it('дві кисті — береться задана незалежно від порядку; лише інша — кисті немає', () => {
    const s = new HandSelector(SWITCH)
    const right = hand('Right', 0.3)
    const left = hand('Left', 0.7)
    expect(s.select([left, right], 'Right', ASPECT)).toBe(right)
    expect(s.select([right, left], 'Right', ASPECT)).toBe(right)
    expect(s.select([left], 'Right', ASPECT)).toBeNull()
    expect(s.select([], 'Right', ASPECT)).toBeNull()
  })

  it('хибна мітка до handSwitchFrames кадрів нічого не змінює', () => {
    const s = new HandSelector(SWITCH)
    const right = hand('Right', 0.3)
    const wrong = hand('Left', 0.3)
    s.select([right], 'Right', ASPECT)
    expect(s.select([wrong], 'Right', ASPECT)).toBe(wrong)
    expect(s.select([right], 'Right', ASPECT)).toBe(right)
    for (let i = 1; i < SWITCH; i++) expect(s.select([wrong], 'Right', ASPECT)).toBe(wrong)
    expect(s.select([wrong], 'Right', ASPECT)).toBeNull()
  })

  it('хибна мітка іншої руки не робить її заданою', () => {
    const s = new HandSelector(SWITCH)
    s.select([hand('Left', 0.7)], 'Right', ASPECT)
    expect(s.select([hand('Right', 0.7)], 'Right', ASPECT)).toBeNull()
    expect(s.select([hand('Left', 0.7)], 'Right', ASPECT)).toBeNull()
  })

  it('інша рука перетинає задану, порядок у результаті змінюється', () => {
    const s = new HandSelector(SWITCH)
    for (let i = 0; i <= 40; i++) {
      const right = hand('Right', 0.5)
      const left = hand('Left', 0.1 + 0.02 * i)
      // when they overlap, only one of the two may be detected
      const seen = i === 20 ? [right] : i % 2 ? [left, right] : [right, left]
      expect(s.select(seen, 'Right', ASPECT)).toBe(right)
    }
  })

  it('одна кисть, знайдена двічі, — це одна кисть', () => {
    const a = hand('Right', 0.5)
    expect(withoutDuplicates([a, hand('Left', 0.505)], ASPECT)).toEqual([a])
    expect(withoutDuplicates([a, hand('Left', 0.7)], ASPECT)).toHaveLength(2)
  })
})
