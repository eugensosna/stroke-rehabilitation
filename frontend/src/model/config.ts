/**
 * Parameters of the kinematic metrics model (chapter 2 of the thesis).
 *
 * All numerical parameters are collected in one object with default values because they
 * are tuned experimentally (chapter 3). The module does not depend on Vue or the DOM.
 */

/** Finger number: 1 — thumb, 2 — index, 3 — middle, 4 — ring, 5 — little finger */
export type Finger = 1 | 2 | 3 | 4 | 5
/** Fingers touched by the thumb (d_k formula) */
export type OpposedFinger = 2 | 3 | 4 | 5

export const FINGERS: readonly Finger[] = [1, 2, 3, 4, 5]
export const OPPOSED_FINGERS: readonly OpposedFinger[] = [2, 3, 4, 5]

/** Kind of the control metric — determines the units and the default Δx_min */
export type MetricKind = 'distance' | 'openness' | 'flexion' | 'depth' | 'position' | 'roll'

/** 1€ filter parameters ("Coordinate filtering" formulas) */
export interface OneEuroParams {
  /** f_c,min — minimum cutoff frequency, Hz */
  fcMin: number
  /** β — cutoff frequency increase with speed, 1/(px/s) for isotropic coordinates */
  beta: number
  /** Fixed cutoff frequency for smoothing the derivative, Hz */
  dCutoff: number
}

/** Difficulty level parameters (θ_g(L) formula, "two up — one down" rule) */
export interface LevelParams {
  /** L_min, L_max — level bounds */
  Lmin: number
  Lmax: number
  /** θ_g,1 — goal threshold of the first level */
  thetaG1: number
  /** Δθ — goal threshold step between levels */
  dTheta: number
  /** t_h at the first level, s, and step Δt_h */
  tHold1: number
  dTHold: number
  /** T_max at the first level, s, and step ΔT (T_max decreases with the level) */
  tMax1: number
  dTMax: number
  /** Lower bound of T_max, s, so that an attempt does not become impossible */
  tMaxMin: number
}

/** Parameters of the exercise finite state machine */
export interface FsmParams {
  /** θ_r — starting position threshold (fraction of the range) */
  thetaR: number
  /** h — hysteresis width near θ_g */
  hysteresis: number
  /** t_lost — duration of hand absence before a pause, s */
  tLost: number
}

/** Calibration parameters */
export interface CalibrationParams {
  /** Percentiles for x_r and x_g (for increasing metrics; reversed for decreasing ones) */
  pLow: number
  pHigh: number
  /** Δx_min — minimum allowed range by metric kind (fractions of s or radians) */
  dxMin: Record<MetricKind, number>
  /** Own Δx_min of a control metric ('d2', 'Phi5'…) instead of the value of its kind */
  dxMinByMetric?: Record<string, number>
  /** Duration of the preparation (countdown) and the recording of a step, s */
  prepS: number
  recordS: number
}

/** Thresholds of hints for the patient */
export interface HintParams {
  /** Hand absent for longer — "hand out of frame" hint, s */
  handLostHintS: number
  /**
   * Hand edge-on to the camera: palm width in the image plane ‖P5 − P17‖_xy,
   * divided by s, below the threshold for edgeOnHoldS seconds.
   */
  palmWidthRatioMin: number
  edgeOnHoldS: number
  /** Signs of fatigue: the first and last fatigueWindow repetitions of the series are compared */
  fatigueWindow: number
  /** Drop in the share of successful attempts (absolute, 0..1) considered noticeable */
  fatigueSuccessDrop: number
  /** Relative drop in the mean amplitude (0..1) considered noticeable */
  fatigueAmplitudeDrop: number
  /**
   * Hand placement in the frame ("closer / further / to the right…" hints).
   * Distance from any landmark to the frame edge below which the hand is considered cut off
   * (fraction of the frame side).
   */
  edgeMargin: number
  /** Allowed bounds of the palm centre horizontally and vertically (fraction of the frame side) */
  centerMin: number
  centerMax: number
  /** Bounds of s / min(W, H): smaller — hand too far, larger — too close */
  scaleMin: number
  scaleMax: number
  /** How many seconds a problem must persist to change the hint (against flicker) */
  placementHoldS: number
}

/** Pointing with a straight finger ("Code Lock" game) */
export interface PointerParams {
  /** A finger is considered straight if the total flexion Φ_k is below the threshold, rad */
  straightMax: number
  /**
   * Time the fingertip is held on the next correct digit before the press, s.
   * The finger must stay within the key all this time, otherwise the countdown restarts.
   */
  dwellS: number
}

export interface ModelConfig {
  filter: OneEuroParams
  fsm: FsmParams
  levels: LevelParams
  calibration: CalibrationParams
  /** I_min,k — minimum allowed isolation for each finger (section "Isolation") */
  isolationMin: Record<Finger, number>
  /**
   * Ratio ΔΦ_j/ΔΦ_k at which an uninvolved finger is considered to have "moved"
   * (for the hint in the isolated movements exercise).
   */
  movedFingerRatio: number
  /** ΔΦ_k below which the target finger movement is considered absent (I_k = 0), rad */
  isolationEps: number
  hints: HintParams
  pointer: PointerParams
  /** Numerical zero for vector lengths (isotropic pixels) */
  eps: number
}

export const DEFAULT_MODEL_CONFIG: ModelConfig = {
  filter: { fcMin: 1.0, beta: 0.01, dCutoff: 1.0 },
  fsm: { thetaR: 0.2, hysteresis: 0.08, tLost: 1.0 },
  levels: {
    Lmin: 1,
    Lmax: 10,
    thetaG1: 0.5,
    dTheta: 0.05,
    tHold1: 0.5,
    dTHold: 0.15,
    tMax1: 8,
    dTMax: 0.5,
    tMaxMin: 2,
  },
  calibration: {
    pLow: 0.05,
    pHigh: 0.95,
    dxMin: { distance: 0.15, openness: 0.15, flexion: 0.35, depth: 0.03, position: 0.1, roll: 0.35 },
    prepS: 3,
    recordS: 5,
  },
  isolationMin: { 1: 0.6, 2: 0.6, 3: 0.4, 4: 0.4, 5: 0.5 },
  movedFingerRatio: 0.5,
  isolationEps: 0.05,
  hints: {
    handLostHintS: 0.3,
    palmWidthRatioMin: 0.3,
    edgeOnHoldS: 0.7,
    fatigueWindow: 5,
    fatigueSuccessDrop: 0.3,
    fatigueAmplitudeDrop: 0.25,
    edgeMargin: 0.02,
    centerMin: 0.15,
    centerMax: 0.85,
    scaleMin: 0.1,
    scaleMax: 0.38,
    placementHoldS: 0.5,
  },
  pointer: { straightMax: 0.6, dwellS: 2 },
  eps: 1e-9,
}

/** Deep merge of partial settings with default values */
export function mergeConfig(overrides: DeepPartial<ModelConfig> = {}): ModelConfig {
  return deepMerge(DEFAULT_MODEL_CONFIG, overrides) as ModelConfig
}

export type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] }

function deepMerge(base: unknown, over: unknown): unknown {
  if (over === undefined) return structuredClone(base)
  if (typeof base !== 'object' || base === null || typeof over !== 'object' || over === null) return over
  const out: Record<string, unknown> = { ...(structuredClone(base) as Record<string, unknown>) }
  for (const [key, value] of Object.entries(over)) {
    out[key] = deepMerge((base as Record<string, unknown>)[key], value)
  }
  return out
}
