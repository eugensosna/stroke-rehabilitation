import { describe, expect, it } from 'vitest'
import { clampPosition, fitSize, initialPosition, initialSize, MARGIN, MIN_WIDTH, overlaps, parseTransparency, parseWindowPlace, positionAt, shareOf } from '@/utils/floatingCamera'

const LAPTOP = { w: 1440, h: 800 }
const PHONE = { w: 390, h: 844 }

describe('плаваюче вікно камери', () => {
  it('початковий розмір — у межах 1/5 вікна браузера з пропорціями камери', () => {
    const laptop = initialSize(4 / 3, LAPTOP)
    expect(laptop.h).toBeCloseTo(160)
    expect(laptop.w).toBeCloseTo(160 * (4 / 3))
    const phone = initialSize(3 / 4, PHONE)
    expect(phone.w).toBeCloseTo(78)
    expect(phone.h).toBeCloseTo(104)
  })

  it('перша поява — зліва знизу', () => {
    const size = initialSize(4 / 3, LAPTOP)
    expect(initialPosition(size, LAPTOP)).toEqual({ x: MARGIN, y: 800 - size.h - MARGIN })
  })

  it('розмір обмежений знизу і розміром вікна браузера', () => {
    expect(fitSize(10, 4 / 3, PHONE).w).toBe(MIN_WIDTH)
    expect(fitSize(5000, 4 / 3, PHONE).w).toBe(390 - 2 * MARGIN)
    expect(fitSize(5000, 4 / 3, LAPTOP).h).toBeCloseTo(800 - 2 * MARGIN)
  })

  it('вікно не виходить за межі екрана', () => {
    const size = { w: 200, h: 150 }
    expect(clampPosition({ x: -50, y: 9000 }, size, LAPTOP)).toEqual({ x: 0, y: 650 })
  })

  it('перекриття з ігровою поверхнею — навіть частиною вікна', () => {
    const game = { left: 300, top: 100, right: 1100, bottom: 600 }
    const size = { w: 200, h: 150 }
    expect(overlaps({ x: 100, y: 200 }, size, game)).toBe(false)
    expect(overlaps({ x: 101, y: 200 }, size, game)).toBe(true)
    expect(overlaps({ x: 400, y: 600 }, size, game)).toBe(false)
  })

  it('збережене положення: те саме місце, а кут лишається кутом на іншому екрані', () => {
    const size = { w: 200, h: 150 }
    const at = positionAt(shareOf({ x: 310, y: 90 }, size, LAPTOP), size, LAPTOP)
    expect(at.x).toBeCloseTo(310)
    expect(at.y).toBeCloseTo(90)
    expect(positionAt(shareOf({ x: 1240, y: 0 }, size, LAPTOP), size, PHONE)).toEqual({ x: 190, y: 0 })
  })

  it('збережене положення: пошкоджений запис відкидається', () => {
    expect(parseWindowPlace('{"x":0.5,"y":1,"width":300}')).toEqual({ x: 0.5, y: 1, width: 300 })
    expect(parseWindowPlace('{"x":0.5,"y":1,"width":null}')?.width).toBeNull()
    for (const raw of [null, '', 'abc', 'null', '{}', '{"x":2,"y":0}', '{"x":"1","y":0}']) expect(parseWindowPlace(raw)).toBeNull()
  })

  it('збережена прозорість: лише значення зі списку, інакше 20 %', () => {
    expect(parseTransparency('60')).toBe(60)
    for (const raw of [null, '', '0', '50', '100', 'abc']) expect(parseTransparency(raw)).toBe(20)
  })
})
