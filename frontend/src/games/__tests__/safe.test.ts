import { describe, expect, it } from 'vitest'
import { seededRng } from '@/dev/syntheticHand'
import { randomCombination, SafeScene } from '@/games/safe'

describe('комбінація сейфа', () => {
  it('не повторює палець двічі поспіль і містить лише доступні пальці', () => {
    const rng = seededRng(3)
    let prev: 2 | 3 | 4 | 5 | null = null
    for (let i = 0; i < 200; i++) {
      const c = randomCombination([2, 3, 5], prev, 4, rng)
      expect(c).toHaveLength(4)
      for (const k of c) {
        expect([2, 3, 5]).toContain(k)
        expect(k).not.toBe(prev)
        prev = k
      }
    }
  })

  it('один доступний палець повторюється, без пальців комбінація порожня', () => {
    expect(randomCombination([4], 4)).toEqual([4, 4, 4, 4])
    expect(randomCombination([])).toEqual([])
  })
})

describe('сцена «Сейф»', () => {
  it('палець змінюється лише після розведення пальців у вдалому повторенні', () => {
    const scene = new SafeScene()
    scene.setCombination([2, 4])
    scene.onSuccess()
    expect(scene.target).toBe(2)
    expect(scene.onRepetitionEnd(false)).toBe(false)
    expect(scene.target).toBe(2)
    expect(scene.onRepetitionEnd(true)).toBe(false)
    expect(scene.target).toBe(4)
    expect(scene.onRepetitionEnd(true)).toBe(true)
    expect(scene.openedCount).toBe(1)
  })
})
