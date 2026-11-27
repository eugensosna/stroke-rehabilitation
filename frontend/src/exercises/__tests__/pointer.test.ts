import { describe, expect, it } from 'vitest'
import { ExerciseEngine, type EngineUpdate, type PointerJudge } from '@/exercises/engine'
import { effectiveRanges } from '@/exercises/calibration'
import { DEFAULT_EXERCISE_SETTINGS, EXERCISES } from '@/exercises/definitions'
import { pointingFinger } from '@/exercises/pointer'
import { seededRng, syntheticHand } from '@/dev/syntheticHand'
import type { HandFrame } from '@/types/landmarks'

const W = 640
const H = 480

describe('палець-вказівник', () => {
  it('перший прямий від вказівного до мізинця; великий не враховується', () => {
    const Phi = { 1: 0, 2: 2, 3: 0.2, 4: 0.1, 5: 2 }
    expect(pointingFinger(Phi, 0.6)).toBe(3)
    expect(pointingFinger({ ...Phi, 2: 0.3 }, 0.6)).toBe(2)
    expect(pointingFinger({ 1: 0, 2: 2, 3: 2, 4: 2, 5: 0.5 }, 0.6)).toBe(5)
    expect(pointingFinger({ 1: 0, 2: 2, 3: 2, 4: 2, 5: 2 }, 0.6)).toBeNull()
  })
})

/** Hand with a straight index finger (others bent): the size changes for "pressing" */
function pointFrames(size: (t: number) => number, duration: number, flexIndex = 0): HandFrame[] {
  const rng = seededRng(3)
  const frames: HandFrame[] = []
  for (let t = 0; t < duration; t += 1 / 30) {
    frames.push({
      landmarks: syntheticHand({
        W,
        H,
        size: size(t),
        cy: 0.75,
        flex: { 1: 0.6, 2: flexIndex, 3: 1, 4: 1, 5: 1 },
        noise: 0.3,
        rng,
      }),
      handedness: 'Right',
      width: W,
      height: H,
      timestamp: 1000 + t * 1000,
      source: 'local',
    })
  }
  return frames
}

const steady = () => 100

function run(judge: PointerJudge | null, frames: HandFrame[]) {
  const engine = new ExerciseEngine(EXERCISES.keypad, effectiveRanges(null), {
    settings: DEFAULT_EXERCISE_SETTINGS,
    startLevel: 1,
  })
  engine.setPointerJudge(judge)
  const updates: EngineUpdate[] = frames.map((f) => engine.process(f))
  const events = updates.flatMap((u) => u.events.map((e) => e.type))
  return { engine, updates, events }
}

/** Game with one key under the finger; key(t) — what is under the finger at time t (s from the start) */
function judgeAt(key: (t: number) => string | null, correct = (k: string) => k === '5'): PointerJudge & { t: number } {
  const j = {
    t: 0,
    hitTest: () => key(j.t),
    isCorrect: correct,
  }
  return j
}

/** Run with the frame time passed into the game */
function runTimed(judge: ReturnType<typeof judgeAt>, duration: number) {
  const engine = new ExerciseEngine(EXERCISES.keypad, effectiveRanges(null), {
    settings: DEFAULT_EXERCISE_SETTINGS,
    startLevel: 1,
  })
  engine.setPointerJudge(judge)
  const updates: EngineUpdate[] = []
  for (const f of pointFrames(steady, duration)) {
    judge.t = (f.timestamp - 1000) / 1000
    updates.push(engine.process(f))
  }
  const events = updates.flatMap((u) => u.events.map((e) => e.type))
  const successAt = updates.find((u) => u.events.some((e) => e.type === 'success'))?.t
  return { engine, updates, events, successAt }
}

describe('вправа «Кодовий замок» (утримання пальця на цифрі)', () => {
  it('2 с на правильній цифрі — натискання; заповнення росте від 0 до 1', () => {
    const { engine, events, updates, successAt } = runTimed(judgeAt(() => '5'), 3)
    expect(events.slice(0, 4)).toEqual(['moveStart', 'goalReached', 'success', 'repetitionEnd'])
    expect(engine.repetitions).toHaveLength(1)
    expect(engine.repetitions[0].success).toBe(true)
    expect(engine.repetitions[0].target).toBe(2)
    // first frame with a finger — t = 1 s (frame time); the press happens after 2 s of holding
    expect(successAt! - 1).toBeGreaterThanOrEqual(2 - 1e-6)
    expect(successAt! - 1).toBeLessThan(2 + 0.05)
    const p = updates[30].feedback.pointer!
    expect(p.finger).toBe(2)
    expect(p.hover).toBe('5')
    expect(p.progress).toBeGreaterThan(0.4)
    expect(p.progress).toBeLessThan(0.6)
  })

  it('палець зійшов з цифри — заповнення скидається, відлік починається спочатку', () => {
    // 1.5 s on the digit, 0.2 s off it, then on the digit again
    const { engine, updates, successAt } = runTimed(judgeAt((t) => (t >= 1.5 && t < 1.7 ? null : '5')), 4.5)
    const off = updates.find((u) => u.t - 1 >= 1.55 && u.t - 1 < 1.7)!
    expect(off.feedback.pointer!.progress).toBe(0)
    expect(engine.repetitions.filter((r) => r.success)).toHaveLength(1)
    // press only 2 s after returning (≈ 1.7 + 2)
    expect(successAt! - 1).toBeGreaterThanOrEqual(3.7 - 0.05)
  })

  it('неправильна цифра не заповнюється й не натискається', () => {
    const { engine, updates, events } = runTimed(judgeAt(() => '3'), 3)
    expect(engine.repetitions).toHaveLength(0)
    expect(events).not.toContain('fail')
    expect(updates.every((u) => !u.feedback.pointer || u.feedback.pointer.progress === 0)).toBe(true)
  })

  it('поза клавішами або без гри натискання немає', () => {
    expect(runTimed(judgeAt(() => null), 3).engine.repetitions).toHaveLength(0)
    expect(run(null, pointFrames(steady, 3)).engine.repetitions).toHaveLength(0)
  })

  it('прямого пальця немає — підказка і немає вказівника', () => {
    const { updates } = run(judgeAt(() => '5'), pointFrames(steady, 1, 1))
    const last = updates[updates.length - 1]
    expect(last.feedback.pointer).toBeNull()
    expect(last.hint).toBe('straightFinger')
  })
})
