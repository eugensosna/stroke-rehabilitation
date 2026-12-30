/**
 * Choice of one hand among those detected in a frame (games played with a set hand).
 *
 * The handedness label of the model may flip for a few frames, so a hand that continues the previous one (its wrist
 * moved little) keeps its label until `switchFrames` frames in a row say otherwise.
 */
import type { Handedness, Landmark } from '@/types/landmarks'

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
