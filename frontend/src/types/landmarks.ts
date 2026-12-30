/** Hand landmark in MediaPipe normalised coordinates (x, y — 0..1 of the frame width/height) */
export interface Landmark {
  x: number
  y: number
  z: number
}

/** Recognition mode: locally in the browser (WASM) or on the server via WebSocket (fallback) */
export type TrackingMode = 'local' | 'remote'

export type Handedness = 'Left' | 'Right'

/** Something for each hand of the patient */
export interface BothHands<T> {
  left: T
  right: T
}

/**
 * One processed frame. The same for local and server-side recognition,
 * so further processing does not know where the data came from.
 */
export interface HandFrame {
  /** 21 points in normalised frame coordinates without mirroring; null — no hand detected */
  landmarks: Landmark[] | null
  /** The patient's left or right hand; null if no hand was detected */
  handedness: Handedness | null
  /** Frame W, H in pixels (for the isotropic coordinates formula) */
  width: number
  height: number
  /** performance.now() at the moment the frame was captured, ms */
  timestamp: number
  source: TrackingMode
  /**
   * Games played with a set hand: labels of all hands in the frame. `landmarks` then belong only to the set hand,
   * null — it is not in the frame even if the other one is.
   */
  visibleHands?: (Handedness | null)[]
  /**
   * Games played with both hands: the points of each hand, null — this hand is not in the frame. `landmarks` are then
   * the points of any visible hand.
   */
  hands?: BothHands<Landmark[] | null>
}

/** Session recording for experiments (landmarks only, no images) */
export interface HandRecording {
  version: 1
  createdAt: string
  userAgent: string
  frames: HandFrame[]
}
