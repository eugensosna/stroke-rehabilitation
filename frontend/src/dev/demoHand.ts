/**
 * Demo frame source (dev only, `?demo=1` parameter): a synthetic hand performs the movement
 * required by the current calibration step or exercise. For UI development and checking
 * the full scenario without a webcam. Not used in the production build.
 * `&hand=left` turns the synthetic hand into a left hand; games for both hands show two hands unless `&hand=` is given.
 */
import type { Handedness, Landmark } from '@/types/landmarks'
import type { DetectedHand } from '@/utils/handSelector'
import { syntheticHand, type SyntheticHandParams } from './syntheticHand'

export interface DemoIntent {
  kind: 'rest' | 'open' | 'pinch' | 'touch' | 'flex' | 'point' | 'sweep' | 'lift' | 'slash' | 'reach' | 'rotate'
  /** Finger for touch/flex; for rotate — 1 towards the other hand, −1 away from it, 0 — the hand is still */
  k?: number
}

const intent: DemoIntent = { kind: 'rest' }
/** Start of the current rotation; null — the next frame */
let rotateT0: number | null = null

export function isDemoMode(): boolean {
  if (!import.meta.env.DEV) return false
  return new URLSearchParams(window.location.search).get('demo') === '1'
}

/** Hand of the synthetic patient: `?hand=left` — left, otherwise right */
export function demoHandedness(): Handedness {
  return new URLSearchParams(window.location.search).get('hand') === 'left' ? 'Left' : 'Right'
}

export function setDemoIntent(next: DemoIntent): void {
  if (next.kind !== intent.kind || next.k !== intent.k) rotateT0 = null
  intent.kind = next.kind
  intent.k = next.k
}

/** Two hands, each on its own side (or only the one from `?hand=`) */
export function demoHands(t: number, W: number, H: number): DetectedHand[] {
  const only = new URLSearchParams(window.location.search).has('hand') ? demoHandedness() : null
  return (['Right', 'Left'] as const)
    .filter((side) => only === null || side === only)
    .map((side) => ({ landmarks: demoLandmarks(side === 'Left' ? t * 0.9 + 1 : t, W, H, side), handedness: side }))
}

/** Movement phase: 0 — starting position, 1 — maximum movement (3.2 s cycle) */
function phase(t: number): number {
  const c = t % 3.2
  if (c < 0.8) return 0
  if (c < 1.4) return (c - 0.8) / 0.6
  if (c < 2.6) return 1
  return 1 - (c - 2.6) / 0.6
}

/** Rotation: 0 — thumb up, 1 — turned (4.6 s cycle); the start is still, as the calibration asks */
function rotatePhase(t: number): number {
  const c = t % 4.6
  if (c < 2) return 0
  if (c < 2.6) return (c - 2) / 0.6
  if (c < 3.7) return 1
  return Math.max(0, 1 - (c - 3.7) / 0.6)
}

export function demoLandmarks(t: number, W: number, H: number, side: Handedness = demoHandedness()): Landmark[] {
  const a = phase(t)
  const p: SyntheticHandParams = {
    W,
    H,
    size: H * 0.24,
    cx: 0.5 + 0.18 * Math.sin(t * 0.5),
    cy: 0.78,
    noise: 0.5,
    // a left hand is the mirror image of a right one in the (unmirrored) camera frame
    mirror: side === 'Left',
  }
  switch (intent.kind) {
    case 'open': {
      const f = 1 - a
      p.flex = { 1: f, 2: f, 3: f, 4: f, 5: f }
      break
    }
    case 'pinch':
      p.thumbTo = { k: 2, amount: a }
      break
    case 'touch':
      p.thumbTo = { k: (intent.k ?? 2) as 2 | 3 | 4 | 5, amount: a }
      break
    case 'flex':
      p.flex = { [intent.k ?? 2]: a }
      break
    case 'sweep':
      // a relaxed hand moves left and right
      p.flex = { 1: 0.1, 2: 0.1, 3: 0.1, 4: 0.1, 5: 0.1 }
      p.cx = 0.5 + 0.28 * Math.sin(t * 1.1)
      break
    case 'lift':
      // a relaxed hand moves up and down through the whole working range
      p.flex = { 1: 0.1, 2: 0.1, 3: 0.1, 4: 0.1, 5: 0.1 }
      p.cy = 0.68 + 0.27 * Math.sin(t * 1.1)
      break
    case 'slash':
      // fast wide movements over the whole working range
      p.flex = { 1: 0.1, 2: 0.1, 3: 0.1, 4: 0.1, 5: 0.1 }
      p.cx = 0.5 + 0.26 * Math.sin(t * 2.6)
      p.cy = 0.68 + 0.22 * Math.sin(t * 1.7)
      break
    case 'reach':
      // a straight index finger moves over the half of the field on the side of the hand; `mirror` turns it over
      p.flex = { 1: 0.6, 2: 0, 3: 1, 4: 1, 5: 1 }
      p.size = H * 0.2
      p.cx = 0.42 + 0.11 * Math.sin(t * 1.9)
      p.cy = 0.88 + 0.22 * Math.sin(t * 1.1)
      break
    case 'rotate':
      // a loose fist with the thumb up; the knuckle line of the synthetic palm is not vertical at 90°
      rotateT0 ??= t
      p.flex = { 1: 0.2, 2: 0.7, 3: 0.7, 4: 0.7, 5: 0.7 }
      p.cx = 0.42
      p.cy = 0.55
      p.rotation = Math.PI / 2 - 0.185 + 0.62 * (intent.k ?? 1) * rotatePhase(t - rotateT0)
      break
    case 'point':
      // straight index finger, the others bent; the hand moves the finger and "presses" by approaching (+35 % size)
      p.flex = { 1: 0.6, 2: 0, 3: 1, 4: 1, 5: 1 }
      p.cx = 0.5 + 0.1 * Math.sin(t * 0.7)
      p.cy = 0.85 + 0.06 * Math.sin(t * 0.43)
      p.size = H * 0.2 * (1 + 0.35 * a)
      break
    default:
      p.flex = { 1: 0.1, 2: 0.1, 3: 0.1, 4: 0.1, 5: 0.1 }
  }
  return syntheticHand(p)
}
