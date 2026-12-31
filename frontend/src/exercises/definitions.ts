/**
 * Description of the game exercises (table 2.1 of the thesis and additional ones): control metric, direction, extra condition.
 */
import { DEFAULT_MODEL_CONFIG, type DeepPartial, type Finger, type MetricKind, type ModelConfig, type OpposedFinger } from '@/model/config'
import type { MetricDirection } from '@/model/calibration'
import type { FrameMetrics } from '@/model/metrics'
import type { ControlMetric, ExerciseId, ExerciseSettings, RangeKey } from '@/types/exercise'
import type { PlayingHandOptions } from '@/composables/usePlayingHand'
import { TENNIS_CONFIG } from '@/games/tennis'
import { t } from '@/i18n'

export interface ExerciseDefinition {
  id: ExerciseId
  /** Name of the exercise and the game for the patient */
  title: string
  gameTitle: string
  /** Short instruction in a large font */
  instruction: string
  /** Kind of the control metric and its direction of change during the movement */
  kind: MetricKind
  direction: MetricDirection
  /** Fingers the game may set (null — no target finger) */
  targets: Finger[] | null
  /** Default finger */
  defaultTarget: Finger | null
  /** Control metric for the given finger */
  metric(target: Finger | null): ControlMetric
  /**
   * Control mode: 'pointer' — pointing with a straight finger and pressing by approaching the camera;
   * 'position' — palm position, and the game counts the repetition (ball hit / missed);
   * 'game' — a calibrated metric, but the game counts the repetition
   */
  control?: 'pointer' | 'position' | 'game'
  /** The series lasts until the game field is cleared, not for a set number of repetitions */
  untilCleared?: boolean
  /** The game is played with a set hand: the patient chooses it or it is recognised before the series */
  playingHand?: PlayingHandOptions
  /** 'both' — two hands are followed at the same time, each on its own; 'one' by default */
  hands?: 'one' | 'both'
  /** Repetitions per series until the specialist sets an own value for this exercise */
  defaultRepetitions?: number
  /** The hand moves in all directions: the report also has the vertical amplitude */
  allDirections?: boolean
  /** A helper may be switched on during the series: the report has its share of the time and the reason of the end */
  helper?: boolean
  /** Model parameters that differ for this exercise (take priority over the settings) */
  config?: DeepPartial<ModelConfig>
}

/** Value of the control metric in a frame */
export function metricValue(m: FrameMetrics, metric: ControlMetric): number {
  switch (metric) {
    case 'O':
      return m.O
    case 'Z':
    case 'X':
    case 'Y':
    case 'R':
      // Z depends on the base distance s₀ and R on the previous angle (engine state), X and Y on the frame size;
      // computed by the engine
      return 0
    case 'd2':
    case 'd3':
    case 'd4':
    case 'd5':
      return m.d[Number(metric[1]) as OpposedFinger]
    default:
      return m.Phi[Number(metric[3]) as Finger]
  }
}

/** Kind and direction of the metric */
export function metricInfo(metric: RangeKey): { kind: MetricKind; direction: MetricDirection } {
  if (metric.startsWith('R')) return { kind: 'roll', direction: 'increasing' }
  if (metric === 'O') return { kind: 'openness', direction: 'increasing' }
  if (metric === 'Z') return { kind: 'depth', direction: 'increasing' }
  if (metric === 'X' || metric === 'Y') return { kind: 'position', direction: 'increasing' }
  if (metric.startsWith('d')) return { kind: 'distance', direction: 'decreasing' }
  return { kind: 'flexion', direction: 'increasing' }
}

/** Finger names in the UI language */
export const FINGER_NAMES: Record<Finger, string> = {
  get 1() {
    return t('fingers.1')
  },
  get 2() {
    return t('fingers.2')
  },
  get 3() {
    return t('fingers.3')
  },
  get 4() {
    return t('fingers.4')
  },
  get 5() {
    return t('fingers.5')
  },
}

const HAND_FRAMES: PlayingHandOptions = {
  detectFrames: TENNIS_CONFIG.handDetectFrames,
  switchFrames: TENNIS_CONFIG.handSwitchFrames,
}

export const EXERCISES: Record<ExerciseId, ExerciseDefinition> = {
  pinch: {
    id: 'pinch',
    get title() {
      return t('exerciseDefs.pinch.title')
    },
    get gameTitle() {
      return t('exerciseDefs.pinch.gameTitle')
    },
    get instruction() {
      return t('exerciseDefs.pinch.instruction')
    },
    kind: 'distance',
    direction: 'decreasing',
    targets: null,
    defaultTarget: null,
    metric: () => 'd2',
  },
  opposition: {
    id: 'opposition',
    get title() {
      return t('exerciseDefs.opposition.title')
    },
    get gameTitle() {
      return t('exerciseDefs.opposition.gameTitle')
    },
    get instruction() {
      return t('exerciseDefs.opposition.instruction')
    },
    kind: 'distance',
    direction: 'decreasing',
    targets: [2, 3, 4, 5],
    defaultTarget: 2,
    metric: (k) => `d${(k ?? 2) as OpposedFinger}` as ControlMetric,
  },
  keypad: {
    id: 'keypad',
    get title() {
      return t('exerciseDefs.keypad.title')
    },
    get gameTitle() {
      return t('exerciseDefs.keypad.gameTitle')
    },
    get instruction() {
      return t('exerciseDefs.keypad.instruction')
    },
    kind: 'depth',
    direction: 'increasing',
    targets: null,
    defaultTarget: null,
    metric: () => 'Z',
    control: 'pointer',
    config: {
      // u — share of time the finger is held on the correct digit (engine); the attempt starts immediately,
      // the press is a full fill (u = 1) without extra holding; the attempt is not time-limited
      // (finger left the key — cancellation); the level changes the size of the working area (game)
      fsm: { thetaR: 0.02, hysteresis: 0.01 },
      levels: { thetaG1: 1, dTheta: 0, tHold1: 0, dTHold: 0, tMax1: 600, dTMax: 0, tMaxMin: 600 },
    },
  },
  openClose: {
    id: 'openClose',
    get title() {
      return t('exerciseDefs.openClose.title')
    },
    get gameTitle() {
      return t('exerciseDefs.openClose.gameTitle')
    },
    get instruction() {
      return t('exerciseDefs.openClose.instruction')
    },
    kind: 'openness',
    direction: 'increasing',
    targets: null,
    defaultTarget: null,
    metric: () => 'O',
  },
  arkanoid: {
    id: 'arkanoid',
    get title() {
      return t('exerciseDefs.arkanoid.title')
    },
    get gameTitle() {
      return t('exerciseDefs.arkanoid.gameTitle')
    },
    get instruction() {
      return t('exerciseDefs.arkanoid.instruction')
    },
    kind: 'position',
    direction: 'increasing',
    targets: null,
    defaultTarget: null,
    metric: () => 'X',
    control: 'position',
    untilCleared: true,
  },
  arkade2: {
    id: 'arkade2',
    get title() {
      return t('exerciseDefs.arkade2.title')
    },
    get gameTitle() {
      return t('exerciseDefs.arkade2.gameTitle')
    },
    get instruction() {
      return t('exerciseDefs.arkade2.instruction')
    },
    kind: 'position',
    direction: 'increasing',
    targets: null,
    defaultTarget: null,
    metric: () => 'X',
    control: 'position',
    untilCleared: true,
  },
  tennis: {
    id: 'tennis',
    get title() {
      return t('exerciseDefs.tennis.title')
    },
    get gameTitle() {
      return t('exerciseDefs.tennis.gameTitle')
    },
    get instruction() {
      return t('exerciseDefs.tennis.instruction')
    },
    kind: 'position',
    direction: 'increasing',
    targets: null,
    defaultTarget: null,
    metric: () => 'Y',
    control: 'position',
    playingHand: HAND_FRAMES,
  },
  fruits: {
    id: 'fruits',
    get title() {
      return t('exerciseDefs.fruits.title')
    },
    get gameTitle() {
      return t('exerciseDefs.fruits.gameTitle')
    },
    get instruction() {
      return t('exerciseDefs.fruits.instruction')
    },
    kind: 'position',
    direction: 'increasing',
    targets: null,
    defaultTarget: null,
    metric: () => 'X',
    control: 'position',
    playingHand: HAND_FRAMES,
    // ten fruits pass too quickly
    defaultRepetitions: 30,
    allDirections: true,
    helper: true,
  },
  balloonPop: {
    id: 'balloonPop',
    get title() {
      return t('exerciseDefs.balloonPop.title')
    },
    get gameTitle() {
      return t('exerciseDefs.balloonPop.gameTitle')
    },
    get instruction() {
      return t('exerciseDefs.balloonPop.instruction')
    },
    kind: 'position',
    direction: 'increasing',
    targets: null,
    defaultTarget: null,
    metric: () => 'X',
    control: 'position',
    hands: 'both',
    defaultRepetitions: 30,
    allDirections: true,
  },
  water: {
    id: 'water',
    get title() {
      return t('exerciseDefs.water.title')
    },
    get gameTitle() {
      return t('exerciseDefs.water.gameTitle')
    },
    get instruction() {
      return t('exerciseDefs.water.instruction')
    },
    kind: 'roll',
    direction: 'increasing',
    targets: null,
    defaultTarget: null,
    metric: () => 'R',
    control: 'game',
    playingHand: HAND_FRAMES,
  },
  isolatedFinger: {
    id: 'isolatedFinger',
    get title() {
      return t('exerciseDefs.isolatedFinger.title')
    },
    get gameTitle() {
      return t('exerciseDefs.isolatedFinger.gameTitle')
    },
    get instruction() {
      return t('exerciseDefs.isolatedFinger.instruction')
    },
    kind: 'flexion',
    direction: 'increasing',
    targets: [1, 2, 3, 4, 5],
    defaultTarget: 2,
    metric: (k) => `Phi${k ?? 2}` as ControlMetric,
  },
}

/** Exercises available in the app: the four of table 2.1 of the thesis, then additional hand movement games */
export const EXERCISE_LIST: ExerciseDefinition[] = [
  EXERCISES.pinch,
  EXERCISES.opposition,
  EXERCISES.openClose,
  EXERCISES.isolatedFinger,
  EXERCISES.keypad,
  EXERCISES.arkanoid,
  EXERCISES.arkade2,
  EXERCISES.tennis,
  EXERCISES.fruits,
  EXERCISES.balloonPop,
  EXERCISES.water,
]

/** Control metrics of the exercise (for all possible fingers) */
export function exerciseMetrics(def: ExerciseDefinition): ControlMetric[] {
  return def.targets ? def.targets.map((k) => def.metric(k)) : [def.metric(null)]
}

/** Default settings until the specialist changes them (or the backend is unavailable) */
export const DEFAULT_EXERCISE_SETTINGS: ExerciseSettings = {
  exercises: EXERCISE_LIST.map((e) => e.id),
  repetitionsPerSeries: 10,
  levels: { ...DEFAULT_MODEL_CONFIG.levels },
  isolationMin: { ...DEFAULT_MODEL_CONFIG.isolationMin },
  dxMin: { ...DEFAULT_MODEL_CONFIG.calibration.dxMin },
  targetFrequencyHz: 0.25,
}
