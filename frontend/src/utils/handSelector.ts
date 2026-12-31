/**
 * Choice of one hand among those detected in a frame (games played with a set hand) and telling the left hand from the
 * right one (games played with both).
 *
 * The handedness label of the model may flip for a few frames, so a hand that continues the previous one (its wrist
 * moved little) keeps its label until `switchFrames` frames in a row say otherwise.
 */
import type { BothHands, Handedness, Landmark } from '@/types/landmarks'

export interface DetectedHand {
  landmarks: Landmark[]
  handedness: Handedness | null
}

/** Largest wrist shift between frames for the same hand, in hand sizes ‖P9 − P0‖ */
const MAX_SHIFT = 0.8
/** Cost of a different label when matching, in hand sizes: crossing hands are told apart by their labels */
const LABEL_COST = 0.5
/** Two detections closer than this (both the wrist and the middle knuckle), in hand sizes, are the same hand */
const DUPLICATE_DISTANCE = 0.3

interface Track {
  wrist: Landmark
  size: number
  label: Handedness | null
  /** Frames in a row with another label */
  disagree: number
  /** Frames in a row without this hand */
  missed: number
  selected: boolean
}

/** Distance in the image plane in fractions of the frame height */
const distance = (a: Landmark, b: Landmark, aspect: number) => Math.hypot((a.x - b.x) * aspect, a.y - b.y)
const sizeOf = (h: DetectedHand, aspect: number) => distance(h.landmarks[0], h.landmarks[9], aspect) || 1e-6

/** The model sometimes reports one hand twice; the first detection stays */
export function withoutDuplicates(hands: DetectedHand[], aspect: number): DetectedHand[] {
  return hands.filter((h, i) =>
    hands.slice(0, i).every((other) => {
      const limit = DUPLICATE_DISTANCE * sizeOf(other, aspect)
      return [0, 9].some((p) => distance(h.landmarks[p], other.landmarks[p], aspect) >= limit)
    }),
  )
}

export class HandSelector {
  private tracks: Track[] = []

  /** @param switchFrames frames in a row before the label of a tracked hand changes */
  constructor(private readonly switchFrames: number) {}

  reset(): void {
    this.tracks = []
  }

  /**
   * The wanted hand of the frame.
   * @param aspect frame width / height
   * @returns null — the wanted hand is not in the frame
   */
  select(hands: readonly DetectedHand[], wanted: Handedness, aspect: number): DetectedHand | null {
    const matched = this.match(hands, aspect)
    const seen = hands.map((hand, i) => {
      const track = matched.get(i) ?? { label: hand.handedness, disagree: 0, selected: false }
      if (hand.handedness === null || hand.handedness === track.label) track.disagree = 0
      else if (track.label === null || ++track.disagree >= this.switchFrames) {
        track.label = hand.handedness
        track.disagree = 0
      }
      return { ...track, wrist: hand.landmarks[0], size: sizeOf(hand, aspect), missed: 0 }
    })
    // a hand lost for a moment is remembered, otherwise its first frame back could be taken for a new hand
    const gone = this.tracks.filter((track) => ![...matched.values()].includes(track) && track.missed < this.switchFrames)

    const own = seen.filter((track) => track.label === wanted)
    // the hand already followed takes precedence over a new one with the same label
    const best = own.find((track) => track.selected) ?? own[0]
    for (const track of seen) track.selected = track === best
    this.tracks = [...seen, ...gone.map((track) => ({ ...track, missed: track.missed + 1 }))]
    return best ? hands[seen.indexOf(best)] : null
  }

  /** Pairs "hand of the frame — hand of the previous frames", the closest first */
  private match(hands: readonly DetectedHand[], aspect: number): Map<number, Track> {
    const pairs = hands.flatMap((hand, i) =>
      this.tracks.flatMap((track) => {
        const shift = distance(hand.landmarks[0], track.wrist, aspect) / track.size
        if (shift > MAX_SHIFT) return []
        return [{ i, track, cost: shift + (hand.handedness === track.label ? 0 : LABEL_COST) }]
      }),
    )
    const out = new Map<number, Track>()
    const used = new Set<Track>()
    for (const { i, track } of pairs.sort((a, b) => a.cost - b.cost)) {
      if (out.has(i) || used.has(track)) continue
      out.set(i, track)
      used.add(track)
    }
    return out
  }
}

const SIDES = ['left', 'right'] as const
type Side = (typeof SIDES)[number]
const otherSide = (side: Side): Side => (side === 'left' ? 'right' : 'left')
const sideOf = (label: Handedness | null): Side | null => (label === null ? null : label === 'Left' ? 'left' : 'right')

/** Costs of a pair "detected hand — side", in hand sizes. A label only decides where the position does not */
const KNOWN_LABEL_COST = 0.1
const NEW_LABEL_COST = 1
/** Without any other sign the hands are not crossed */
const CROSSED_COST = 0.01

/** Where the wrist is expected in the next frame and its shift per frame */
interface Slot {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  /** Frames in a row without this hand */
  missed: number
}

/**
 * Left and right hand of the patient over the frames. A hand continues the one whose wrist was expected nearest, so
 * hands that cross keep their sides. The sides are exchanged only after `switchFrames` frames in a row in which no
 * label agrees with them; both change at once, so one side never belongs to two hands.
 */
export class HandPairTracker {
  private slots: BothHands<Slot | null> = { left: null, right: null }
  private wrongFrames = 0

  constructor(private readonly switchFrames: number) {}

  reset(): void {
    this.slots = { left: null, right: null }
    this.wrongFrames = 0
  }

  /**
   * @param hands at most two hands of the (unmirrored) frame without duplicates
   * @param aspect frame width / height
   * @returns both null in the frame in which the sides are exchanged: the movement of each hand starts anew
   */
  update(hands: readonly DetectedHand[], aspect: number): BothHands<DetectedHand | null> {
    const [a, b] = hands
    const options: BothHands<DetectedHand | null>[] = !a
      ? [{ left: null, right: null }]
      : [
          { left: a, right: b ?? null },
          { left: b ?? null, right: a },
        ]
    const costs = options.map((o) => this.cost(o, aspect))
    const seen = options[costs.indexOf(Math.min(...costs))]

    const labels = SIDES.flatMap((side) => (seen[side] ? [{ side, label: sideOf(seen[side].handedness) }] : []))
    if (labels.length > 0) {
      this.wrongFrames = labels.every(({ side, label }) => label === otherSide(side)) ? this.wrongFrames + 1 : 0
    }
    for (const side of SIDES) this.slots[side] = this.next(this.slots[side], seen[side], aspect)
    if (this.wrongFrames < this.switchFrames) return seen

    this.slots = { left: this.slots.right, right: this.slots.left }
    this.wrongFrames = 0
    return { left: null, right: null }
  }

  private cost(pair: BothHands<DetectedHand | null>, aspect: number): number {
    let sum = 0
    for (const side of SIDES) {
      const hand = pair[side]
      if (!hand) continue
      const slot = this.slots[side]
      const wrist = hand.landmarks[0]
      const shift = slot ? Math.hypot(wrist.x * aspect - slot.x, wrist.y - slot.y) / slot.size : Infinity
      const known = shift <= MAX_SHIFT
      const disagrees = sideOf(hand.handedness) === otherSide(side)
      sum += (known ? shift : MAX_SHIFT) + (disagrees ? (known ? KNOWN_LABEL_COST : NEW_LABEL_COST) : 0)
    }
    // the patient faces the camera: the right hand is on the left of the unmirrored frame
    if (pair.left && pair.right && pair.left.landmarks[0].x < pair.right.landmarks[0].x) sum += CROSSED_COST
    return sum
  }

  private next(slot: Slot | null, hand: DetectedHand | null, aspect: number): Slot | null {
    if (!hand) {
      // a hidden hand is expected to go on moving for a moment
      if (!slot || slot.missed >= this.switchFrames) return null
      return { ...slot, x: slot.x + slot.vx, y: slot.y + slot.vy, missed: slot.missed + 1 }
    }
    const x = hand.landmarks[0].x * aspect
    const y = hand.landmarks[0].y
    const size = sizeOf(hand, aspect)
    if (!slot || Math.hypot(x - slot.x, y - slot.y) / slot.size > MAX_SHIFT) return { x, y, vx: 0, vy: 0, size, missed: 0 }
    const vx = slot.vx + (x - slot.x) / 2
    const vy = slot.vy + (y - slot.y) / 2
    return { x: x + vx, y: y + vy, vx, vy, size, missed: 0 }
  }
}
