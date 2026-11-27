/**
 * Опис чотирьох ігрових вправ (табл. 2.1 роботи): керуючий показник, напрям, додаткова умова.
 */
import { DEFAULT_MODEL_CONFIG, type DeepPartial, type Finger, type MetricKind, type ModelConfig, type OpposedFinger } from '@/model/config'
import type { MetricDirection } from '@/model/calibration'
import type { FrameMetrics } from '@/model/metrics'
import type { ControlMetric, ExerciseId, ExerciseSettings } from '@/types/exercise'
import { t } from '@/i18n'

export interface ExerciseDefinition {
  id: ExerciseId
  /** Назва вправи і гри для пацієнта */
  title: string
  gameTitle: string
  /** Коротка інструкція великим шрифтом */
  instruction: string
  /** Рід керуючого показника і напрям його зміни під час руху */
  kind: MetricKind
  direction: MetricDirection
  /** Пальці, які може задавати гра (null — без заданого пальця) */
  targets: Finger[] | null
  /** Палець за замовчуванням */
  defaultTarget: Finger | null
  /** Керуючий показник для заданого пальця */
  metric(target: Finger | null): ControlMetric
  /**
   * Спосіб керування: 'pointer' — вказування прямим пальцем і натискання наближенням до камери;
   * 'position' — положення долоні, а повторення зараховує гра (відбитий / пропущений м'яч)
   */
  control?: 'pointer' | 'position'
  /** Параметри моделі, що відрізняються для цієї вправи (мають пріоритет над налаштуваннями) */
  config?: DeepPartial<ModelConfig>
}

/** Значення керуючого показника в кадрі */
export function metricValue(m: FrameMetrics, metric: ControlMetric): number {
  switch (metric) {
    case 'O':
      return m.O
    case 'Z':
    case 'X':
      // Z залежить від базової відстані s₀ (стан рушія), X — від розміру кадру; обчислює рушій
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

/** Рід і напрям показника */
export function metricInfo(metric: ControlMetric): { kind: MetricKind; direction: MetricDirection } {
  if (metric === 'O') return { kind: 'openness', direction: 'increasing' }
  if (metric === 'Z') return { kind: 'depth', direction: 'increasing' }
  if (metric === 'X') return { kind: 'position', direction: 'increasing' }
  if (metric.startsWith('d')) return { kind: 'distance', direction: 'decreasing' }
  return { kind: 'flexion', direction: 'increasing' }
}

/** Назви пальців мовою інтерфейсу */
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
      // u — частка часу утримання пальця на правильній цифрі (рушій); спроба починається одразу,
      // натискання — повне заповнення (u = 1) без додаткового утримання; спроба не обмежена в часі
      // (палець зійшов з клавіші — скасування); рівень змінює розмір робочої зони (гра)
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

/**
 * Вправи, що є в застосунку (з іграми). «Протиставлення великого пальця» (opposition) та
 * «Ізольовані рухи пальців» (isolatedFinger) лишаються в описі моделі й тестах рушія, але ігор для них зараз немає.
 */
export const EXERCISE_LIST: ExerciseDefinition[] = [
  EXERCISES.pinch,
  EXERCISES.keypad,
  EXERCISES.openClose,
  EXERCISES.arkanoid,
  EXERCISES.arkade2,
]

/** Керуючі показники вправи (для всіх можливих пальців) */
export function exerciseMetrics(def: ExerciseDefinition): ControlMetric[] {
  return def.targets ? def.targets.map((k) => def.metric(k)) : [def.metric(null)]
}

/** Типові налаштування, поки фахівець їх не змінив (або бекенд недоступний) */
export const DEFAULT_EXERCISE_SETTINGS: ExerciseSettings = {
  exercises: ['pinch', 'keypad', 'openClose', 'arkanoid', 'arkade2'],
  repetitionsPerSeries: 10,
  levels: { ...DEFAULT_MODEL_CONFIG.levels },
  isolationMin: { ...DEFAULT_MODEL_CONFIG.isolationMin },
  dxMin: { ...DEFAULT_MODEL_CONFIG.calibration.dxMin },
  targetFrequencyHz: 0.25,
}
