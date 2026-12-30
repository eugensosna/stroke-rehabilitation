import { describe, expect, it } from 'vitest'
import { syntheticHand } from '@/dev/syntheticHand'
import type { Handedness } from '@/types/landmarks'
import { HandPairTracker, type DetectedHand } from '@/utils/handSelector'

const SWITCH = 5
const ASPECT = 640 / 480
const hand = (handedness: Handedness, cx: number, cy = 0.75): DetectedHand => ({
  landmarks: syntheticHand({ W: 640, H: 480, size: 80, cx, cy }),
  handedness,
})
const NONE = { left: null, right: null }

describe('дві кисті в кадрі', () => {
  // the frame is not mirrored: the right hand of the patient is on its left side
  it('мітки, що помінялися на 1–2 кадри, не міняють руки місцями', () => {
    const p = new HandPairTracker(SWITCH)
    for (const swapped of [0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0]) {
      const right = hand(swapped ? 'Left' : 'Right', 0.3)
      const left = hand(swapped ? 'Right' : 'Left', 0.7)
      expect(p.update(swapped ? [left, right] : [right, left], ASPECT)).toEqual({ left, right })
    }
  })

  it('стійка зміна міток міняє обидві сторони разом, рух починається заново', () => {
    const p = new HandPairTracker(SWITCH)
    p.update([hand('Right', 0.3), hand('Left', 0.7)], ASPECT)
    const a = hand('Left', 0.3)
    const b = hand('Right', 0.7)
    for (let i = 1; i < SWITCH; i++) expect(p.update([a, b], ASPECT)).toEqual({ left: b, right: a })
    expect(p.update([a, b], ASPECT)).toEqual(NONE)
    expect(p.update([a, b], ASPECT)).toEqual({ left: a, right: b })
  })

  it('однакові мітки: сторона не може належати двом кистям і не стрибає', () => {
    const p = new HandPairTracker(SWITCH)
    const right = hand('Right', 0.3)
    p.update([right, hand('Left', 0.7)], ASPECT)
    const left = hand('Right', 0.7)
    for (let i = 0; i < 20; i++) expect(p.update(i % 2 ? [left, right] : [right, left], ASPECT)).toEqual({ left, right })
    // never seen before: the hands are not crossed
    expect(new HandPairTracker(SWITCH).update([left, right], ASPECT)).toEqual({ left, right })
  })

  it.each([
    ['мітки правильні', () => false],
    ['мітки хибні біля перетину', (i: number) => i >= 19 && i <= 21],
  ])('руки перетинаються, кисті зберігають сторони: %s', (_, wrong) => {
    const p = new HandPairTracker(SWITCH)
    for (let i = 0; i <= 40; i++) {
      const swap = wrong(i)
      const right = hand(swap ? 'Left' : 'Right', 0.3 + 0.01 * i, 0.75)
      const left = hand(swap ? 'Right' : 'Left', 0.7 - 0.01 * i, 0.8)
      // one hand hides the other for a moment
      if (i === 20) expect(p.update([left], ASPECT)).toEqual({ left, right: null })
      else expect(p.update(i % 2 ? [left, right] : [right, left], ASPECT)).toEqual({ left, right })
    }
  })

  it('одна рука зникла — друга лишається собою; повернулася — на свою сторону', () => {
    const p = new HandPairTracker(SWITCH)
    const right = hand('Right', 0.3)
    const left = hand('Left', 0.7)
    p.update([right, left], ASPECT)
    for (let i = 0; i < 20; i++) expect(p.update([left], ASPECT)).toEqual({ left, right: null })
    expect(p.update([left, right], ASPECT)).toEqual({ left, right })
    expect(p.update([], ASPECT)).toEqual(NONE)
  })
})
