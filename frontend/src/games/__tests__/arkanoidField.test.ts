import { describe, expect, it } from 'vitest'
import { FIELD_H, FIELD_W, fieldHeight } from '@/games/arkanoid'
import { CAMERA_VISIBILITY, parseCameraVisibility } from '@/composables/useCompactGameView'
import { containRect, coverRect } from '@/utils/drawHandSkeleton'

describe('game field on tablets', () => {
  it('grows in portrait and is never lower than the standard one in landscape', () => {
    expect(fieldHeight(784, 900)).toBeCloseTo((FIELD_W * 900) / 784)
    expect(fieldHeight(1264, 600)).toBe(FIELD_H)
    expect(fieldHeight(300, 3000)).toBe(1000)
  })

  it('the whole camera frame is inside the box with contain and fills it with cover', () => {
    expect(containRect(800, 1000, 640, 480)).toEqual({ x: 0, y: 200, width: 800, height: 600 })
    expect(coverRect(800, 1000, 640, 480).height).toBeCloseTo(1000)
  })

  it('an invalid saved camera visibility is replaced with the default', () => {
    expect(parseCameraVisibility('0.55')).toBe(0.55)
    for (const raw of [null, '', 'abc', '0', '1']) expect(parseCameraVisibility(raw)).toBe(CAMERA_VISIBILITY.default)
  })
})
