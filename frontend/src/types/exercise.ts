/**
 * Types of exercises, calibration and series reports (task 3). API contract — docs/api-exercise.md.
 * Only numerical metrics are sent to the server, without landmark coordinates or images.
 */
import type { Finger, LevelParams, MetricKind } from '@/model/config'
import type { BothHands, TrackingMode } from './landmarks'

/** Exercises from table 2.1 of the thesis */
export type ExerciseId = 'pinch' | 'opposition' | 'keypad' | 'openClose' | 'isolatedFinger' | 'arkanoid' | 'arkade2' | 'tennis' | 'fruits' | 'balloonPop' | 'water'

/** The patient's hand the game is played with */
export type PlayingHand = 'left' | 'right'

/** Direction in which the hand is turned: towards the other hand or away from it */
export type RollDirection = 'inward' | 'outward'

/** Why a balloon was not popped by the patient: it flew away or burst against the cactus */
export type FailReason = 'missed' | 'cactus'

/** Why a series ended: all repetitions done, a bomb was cut, stopped with the button */
export type EndReason = 'completed' | 'bomb' | 'stopped'

/**
 * Control metrics: d_2..d_5 (fractions of s), O (fractions of s), Φ_1..Φ_5 (rad in the model, degrees in reports),
 * Z — approach of the hand to the camera, fraction of the initial distance: Z = 1 − s₀/s;
 * X — horizontal position of the palm centre on screen, fraction of the frame width (0 — left);
 * Y — height of the palm centre, fraction of the frame height (0 — bottom). Its amplitude is the vertical range of the
 * hand in the frame, so it also contains the movement of the trunk;
 * R — rotation of the hand about the forearm that points at the camera (rad in the model, degrees in reports):
 * 0 — thumb up, positive — in the direction chosen for the exercise.
 */
export type ControlMetric = 'd2' | 'd3' | 'd4' | 'd5' | 'O' | 'Phi1' | 'Phi2' | 'Phi3' | 'Phi4' | 'Phi5' | 'Z' | 'X' | 'Y' | 'R'

/** R is calibrated for each hand and direction on its own */
export type RollKey = `R_${PlayingHand}_${RollDirection}`
/** What a calibration range belongs to */
export type RangeKey = ControlMetric | RollKey

/** Calibration range in model units (radians for angles, fractions of s for distances) */
export interface StoredRange {
  xr: number
  xg: number
  unavailable: boolean
}

export type CalibrationRanges = Partial<Record<RangeKey, StoredRange>>

/** Calibration result stored on the server */
export interface CalibrationRecord {
  id?: number
  /** ISO-8601 */
  createdAt: string
  /** Full or short calibration */
  kind: 'full' | 'short'
  /** Ranges of the control metrics, model units */
  ranges: CalibrationRanges
}

/** Series length, pace and difficulty of one exercise */
export interface ExerciseConfig {
  /** Number of repetitions per series */
  repetitionsPerSeries: number
  /** Level bounds and parameter steps */
  levels: LevelParams
  /** Recommended repetition frequency, Hz (in "Hot-Air Balloon" it also sets the obstacles) */
  targetFrequencyHz: number
}

/** Patient exercise settings set by the rehabilitation specialist; the common values apply to exercises without own ones */
export interface ExerciseSettings extends ExerciseConfig {
  /** Assigned exercises */
  exercises: ExerciseId[]
  /** Own values of the exercises */
  perExercise?: Partial<Record<ExerciseId, ExerciseConfig>>
  /** I_min,k for each finger */
  isolationMin: Record<Finger, number>
  /** Δx_min by metric kind (fractions of s; radians for angles) */
  dxMin: Record<MetricKind, number>
  /** Own Δx_min of a metric, the same units */
  dxMinByMetric?: Partial<Record<ControlMetric, number>>
  /** "Fill the glass": where the jug is tilted; 'inward' by default */
  rollDirection?: RollDirection
}

/** Number of series of one exercise per day */
export interface PlanItem {
  exerciseId: ExerciseId
  series: number
}

/** Plan for a day: in force from `date` until the next plan; null — no plan yet */
export interface ExercisePlan {
  date: string | null
  items: PlanItem[]
}

/** Details of one repetition (without landmark coordinates) */
export interface RepetitionReport {
  index: number
  /** Target finger (for opposition and isolated movements) */
  target: Finger | null
  /** Control metric of the repetition */
  metric: ControlMetric
  /** Times t_s, t_m, t_e relative to the series start, s */
  startS: number
  goalS: number | null
  endS: number
  success: boolean
  /** The game helped to complete the repetition (only games with help) */
  assisted?: boolean
  level: number
  /** A_m in degrees (angles) or fractions of s (distances) */
  amplitude: number | null
  /** Vertical range of the palm centre, fraction of the frame height (only games with movements in all directions) */
  amplitudeY?: number | null
  /** Hold time, s */
  holdTimeS: number
  /** I_k for isolated movements */
  isolation: number | null
  /** There was a pause before the repetition because the hand was lost */
  pausedBefore: boolean
  /**
   * Joint angles (degrees) at the moment of maximum u: for each finger 1..5 —
   * MCP, PIP, DIP (for the thumb — MCP, IP).
   */
  jointAnglesDeg: number[][] | null
  /** Only games played with both hands: the side of the target, the hand that hit it (null — none) */
  side?: PlayingHand
  hand?: PlayingHand | null
  failReason?: FailReason
  /** From the appearance of the target to the hit, s */
  reachTimeS?: number
  /** Straight distance divided by the way of the fingertip, 0..1; null — the hand hardly moved */
  pathEfficiency?: number | null
  /** Only "Fill the glass": water level minus the mark, fraction of the glass; negative — too little */
  fillError?: number
  /** How many times the water was started: 1 — the glass was filled in one go */
  pourCount?: number
}

/** Results of one side in a game played with both hands */
export interface SideReport {
  /** Targets on this side, those hit with its own hand and with the help of the other one */
  attempts: number
  own: number
  assisted: number
  /** Means over the targets hit with the own hand; null — no data */
  meanReachTimeS: number | null
  meanPathEfficiency: number | null
}

/** Calibration range in report units */
export interface ReportRange {
  metric: ControlMetric
  /** x_r, x_g — degrees for angles, fractions of s for distances */
  xr: number
  xg: number
}

/** Series report as in table 2.2 of the thesis */
export interface SeriesReport {
  exerciseId: ExerciseId
  /** ISO-8601 of the series start */
  startedAt: string
  /** N, N_s */
  attempts: number
  successes: number
  /** Successful repetitions completed with the help of the game (only games with help) */
  assistedCount?: number
  /** The hand the series was played with (only games with a choice of the hand) */
  playingHand?: PlayingHand
  /** Only games played with both hands */
  sides?: BothHands<SideReport>
  /** Only games with a helper: why the series ended and the share of the active time with the helper, % */
  endReason?: EndReason
  helperShare?: number
  /** Only "Fill the glass": mean of |fillError|, fraction of the glass */
  meanFillError?: number | null
  /** N_s/N, % (null if there were no attempts) */
  successRatePct: number | null
  /** Ā, A_max — degrees or fractions of s */
  meanAmplitude: number | null
  maxAmplitude: number | null
  amplitudeUnit: 'deg' | 's' | 'depth' | 'frame'
  /** f, Hz; null when M < 3 */
  frequencyHz: number | null
  /** V, %; null when M < 3 */
  rhythmCvPct: number | null
  /** t̄_h, s */
  meanHoldTimeS: number | null
  /** Ī_k (isolated movements only) */
  meanIsolation: number | null
  /** x_r, x_g of the control metrics */
  ranges: ReportRange[]
  /** Initial and final L */
  startLevel: number
  endLevel: number
  /** Active working time, min */
  activeDurationMin: number
  /** Share of frames with a hand, % */
  detectionRatePct: number
  /** Processing mode and mean processing rate, frames/s */
  trackingMode: TrackingMode
  meanFps: number
  repetitions: RepetitionReport[]
}

/** Saved series (server response) */
export interface SeriesRecord extends SeriesReport {
  id: number
  savedAt: string
}
