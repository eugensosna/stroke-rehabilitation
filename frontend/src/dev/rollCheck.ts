/**
 * Check of the hand rotation angle on a recording (?record=1), step 9.1 of the "Fill the glass" task.
 * Protocol: the hand in the starting position is still for about 6 seconds, then turns slowly there and back 5 times.
 */
import { DEFAULT_MODEL_CONFIG } from '../model/config'
import { toIsotropic } from '../model/coords'
import { HandFilter } from '../model/handFilter'
import { RollTracker } from '../model/roll'
import type { HandFrame, Handedness } from '../types/landmarks'

/** The still part is the calmest one of this length, so the exact time of the protocol does not matter, s */
export const STILL_S = 4
export const TURNS = 5
/** A longer pause between frames means that the page was stopped (hidden tab, busy computer), s */
export const MAX_STALL_S = 0.5
/** Acceptance criteria */
export const MIN_HAND_PCT = 90
export const MAX_STILL_DEG = 5

/** Why the recording says nothing about the recognition and has to be repeated */
export type RollProblem = 'noHand' | 'stalled' | 'noStill' | 'fewTurns'

export interface RollCheck {
  /** Before the first frame with a hand, s; this time and the time after the last one are left out below */
  leadS: number
  frames: number
  durationS: number
  fps: number
  /** Frames with a hand, % */
  handPct: number
  /** Longest gap without a hand, s */
  longestGapS: number
  /** Among the frames with a hand: the angle is reliable and the label is the expected one, % */
  reliablePct: number
  labelPct: number | null
  /** Angle in the still part: max − min and standard deviation, degrees; null — no data */
  stillRangeDeg: number | null
  stillSdDeg: number | null
  /** Range of the rotation (5th to 95th percentile), degrees, and the number of turns there and back */
  turnRangeDeg: number | null
  turns: number
  /** Longest pause between frames, s */
  longestStallS: number
  problems: RollProblem[]
  accepted: boolean
}

const DEG = 180 / Math.PI
const pct = (part: number, all: number) => (all > 0 ? (100 * part) / all : 0)

interface Sample {
  t: number
  deg: number
}

/** The part of STILL_S seconds without gaps in which the angle changes least; null — there is none */
function calmest(samples: readonly Sample[]): number[] | null {
  let best: { range: number; part: Sample[] } | null = null
  for (let i = 0, j = 0; i < samples.length; i++) {
    j = Math.max(j, i)
    while (j + 1 < samples.length && samples[j].t - samples[i].t < STILL_S && samples[j + 1].t - samples[j].t <= MAX_STALL_S) j++
    if (samples[j].t - samples[i].t < STILL_S) continue
    const part = samples.slice(i, j + 1)
    const deg = part.map((s) => s.deg)
    const range = Math.max(...deg) - Math.min(...deg)
    if (!best || range < best.range) best = { range, part }
  }
  return best && best.part.map((s) => s.deg)
}

/** Turns there and back: the angle goes from the start most of the way to the far end and returns */
function countTurns(angles: readonly number[], start: number, end: number): number {
  let away = false
  let turns = 0
  for (const a of angles) {
    const u = (a - start) / (end - start)
    if (!away && u > 0.6) away = true
    else if (away && u < 0.3) {
      away = false
      turns++
    }
  }
  return turns
}

export function checkRoll(recording: readonly HandFrame[], expected: Handedness | null = null): RollCheck {
  const seen = recording.flatMap((f, i) => (f.landmarks ? [i] : []))
  const frames = seen.length > 0 ? recording.slice(seen[0], seen[seen.length - 1] + 1) : []
  const { filter: params, fsm } = DEFAULT_MODEL_CONFIG
  const filter = new HandFilter(params, fsm.tLost)
  const tracker = new RollTracker()
  const t0 = frames.length > 0 ? frames[0].timestamp / 1000 : 0
  const samples: Sample[] = []
  let hands = 0
  let labelled = 0
  let gap = 0
  let stall = 0
  let lastHand = 0
  let t = 0
  for (const f of frames) {
    const now = f.timestamp / 1000 - t0
    stall = Math.max(stall, now - t)
    t = now
    const P = filter.update(f.landmarks && toIsotropic(f.landmarks, f.width, f.height), t)
    if (!P) {
      gap = Math.max(gap, t - lastHand)
      continue
    }
    lastHand = t
    hands++
    if (f.handedness === expected) labelled++
    const roll = tracker.update(P)
    if (roll.reliable) samples.push({ t, deg: roll.angle! * DEG })
  }

  const still = calmest(samples)
  const mean = still ? still.reduce((a, b) => a + b, 0) / still.length : 0
  const all = samples.map((s) => s.deg)
  const sorted = [...all].sort((a, b) => a - b)
  const at = (p: number) => sorted[Math.round(p * (sorted.length - 1))]
  const [lo, hi] = [at(0.05), at(0.95)]
  const turns = still ? countTurns(all, mean, Math.abs(mean - lo) > Math.abs(mean - hi) ? lo : hi) : 0
  const handPct = pct(hands, frames.length)
  const stillRangeDeg = still && Math.max(...still) - Math.min(...still)

  const problems: RollProblem[] = []
  if (hands === 0) problems.push('noHand')
  else {
    if (stall > MAX_STALL_S) problems.push('stalled')
    if (!still) problems.push('noStill')
    if (turns < TURNS) problems.push('fewTurns')
  }
  return {
    leadS: frames.length > 0 ? t0 - recording[0].timestamp / 1000 : 0,
    frames: frames.length,
    durationS: t,
    fps: t > 0 ? (frames.length - 1) / t : 0,
    handPct,
    longestGapS: gap,
    reliablePct: pct(samples.length, hands),
    labelPct: expected ? pct(labelled, hands) : null,
    stillRangeDeg,
    stillSdDeg: still && Math.sqrt(still.reduce((a, b) => a + (b - mean) ** 2, 0) / (still.length - 1)),
    turnRangeDeg: samples.length > 1 ? hi - lo : null,
    turns,
    longestStallS: stall,
    problems,
    accepted: problems.length === 0 && handPct >= MIN_HAND_PCT && stillRangeDeg !== null && stillRangeDeg <= MAX_STILL_DEG,
  }
}
