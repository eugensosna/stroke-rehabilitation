/** Fields of the exercise settings form: bounds (the same as on the server, ExercisePayloads) and display units */
import { dxMinOf } from '@/exercises/calibration'
import { EXERCISE_LIST, EXERCISES } from '@/exercises/definitions'
import { levelThresholds } from '@/model/adaptation'
import { settingsFor } from '@/services/exercise_service'
import type { ControlMetric, ExerciseConfig, ExerciseId, ExerciseSettings } from '@/types/exercise'

export interface SettingsField {
  /** Path in ExerciseSettings; its last part is also the translation key */
  path: string
  /** Bounds and step in display units */
  min: number
  max: number
  step: number
  /** Display value = stored value × scale */
  scale?: number
  unit?: 's' | '%' | '°' | 'Hz'
}

const DEG = 180 / Math.PI

export const SERIES_FIELDS: SettingsField[] = [
  { path: 'repetitionsPerSeries', min: 1, max: 100, step: 1 },
  { path: 'targetFrequencyHz', min: 0.05, max: 2, step: 0.05, unit: 'Hz' },
]
export const LEVEL_FIELDS: SettingsField[] = [
  { path: 'levels.Lmin', min: 1, max: 100, step: 1 },
  { path: 'levels.Lmax', min: 1, max: 100, step: 1 },
  { path: 'levels.thetaG1', min: 30, max: 100, step: 1, scale: 100, unit: '%' },
  { path: 'levels.dTheta', min: 0, max: 50, step: 1, scale: 100, unit: '%' },
  { path: 'levels.tHold1', min: 0, max: 10, step: 0.05, unit: 's' },
  { path: 'levels.dTHold', min: 0, max: 5, step: 0.05, unit: 's' },
  { path: 'levels.tMax1', min: 1, max: 60, step: 0.5, unit: 's' },
  { path: 'levels.dTMax', min: 0, max: 10, step: 0.1, unit: 's' },
  { path: 'levels.tMaxMin', min: 1, max: 60, step: 0.5, unit: 's' },
]
export const ISOLATION_FIELDS: SettingsField[] = [1, 2, 3, 4, 5].map((k) => ({
  path: `isolationMin.${k}`,
  min: 0,
  max: 100,
  step: 1,
  scale: 100,
  unit: '%' as const,
}))
/** Δx_min of every calibrated control metric */
export const RANGE_FIELDS: SettingsField[] = (
  ['d2', 'd3', 'd4', 'd5', 'O', 'Phi1', 'Phi2', 'Phi3', 'Phi4', 'Phi5', 'R'] as const
).map((m) =>
  m.startsWith('Phi') || m === 'R'
    ? { path: `dxMinByMetric.${m}`, min: 1, max: 170, step: 1, scale: DEG, unit: '°' as const }
    : { path: `dxMinByMetric.${m}`, min: 0.01, max: 3, step: 0.01 },
)
const INTEGER = new Set(['repetitionsPerSeries', 'levels.Lmin', 'levels.Lmax'])

type Tree = Record<string, unknown>

/** @param s the settings or the own values of an exercise */
export function readField(s: ExerciseSettings | ExerciseConfig, f: SettingsField): number {
  const v = f.path.split('.').reduce<unknown>((o, key) => (o as Tree)[key], s) as number
  return Math.round(v * (f.scale ?? 1) * 100) / 100
}

export function writeField(s: ExerciseSettings | ExerciseConfig, f: SettingsField, shown: number): void {
  const keys = f.path.split('.')
  const last = keys.pop()!
  const parent = keys.reduce<unknown>((o, key) => (o as Tree)[key], s) as Tree
  parent[last] = Math.round((shown / (f.scale ?? 1)) * 10_000) / 10_000
}

/** All values that the form edits are present: own values of every exercise and Δx_min of every metric */
export function editableSettings(s: ExerciseSettings): ExerciseSettings {
  const perExercise = Object.fromEntries(
    EXERCISE_LIST.map(({ id }) => {
      const own = settingsFor(s, id)
      return [id, structuredClone({
        repetitionsPerSeries: own.repetitionsPerSeries,
        targetFrequencyHz: own.targetFrequencyHz,
        levels: own.levels,
      })]
    }),
  )
  const dxMinByMetric = Object.fromEntries(
    RANGE_FIELDS.map((f) => f.path.split('.')[1] as ControlMetric).map((m) => [m, dxMinOf(m, s)]),
  )
  return { ...s, perExercise, dxMinByMetric }
}

/** Games that last until the field is cleared have neither a number of repetitions nor a pace */
export const seriesFields = (id: ExerciseId): SettingsField[] => (EXERCISES[id].untilCleared ? [] : SERIES_FIELDS)

/** Level fields that affect the exercise: the games with their own goal use only the level bounds */
export const levelFields = (id: ExerciseId): SettingsField[] =>
  EXERCISES[id].control ? LEVEL_FIELDS.slice(0, 2) : LEVEL_FIELDS

export type SettingsError = {
  /** The exercise whose own value is wrong; absent — a common value */
  exercise?: ExerciseId
  path: string
  code: 'range' | 'noExercises' | 'levels' | 'attemptTime' | 'holdTooLong'
  min?: number
  max?: number
}

function rangeErrors(s: ExerciseSettings | ExerciseConfig, fields: SettingsField[]): SettingsError[] {
  return fields.flatMap((f) => {
    const v = readField(s, f)
    const ok = Number.isFinite(v) && v >= f.min && v <= f.max && (!INTEGER.has(f.path) || Number.isInteger(v))
    return ok ? [] : [{ path: f.path, code: 'range' as const, min: f.min, max: f.max }]
  })
}

function configErrors(c: ExerciseConfig): SettingsError[] {
  const errors = rangeErrors(c, [...SERIES_FIELDS, ...LEVEL_FIELDS])
  if (errors.length > 0) return errors
  const L = c.levels
  if (L.Lmin > L.Lmax) return [{ path: 'levels.Lmax', code: 'levels' }]
  if (L.tMaxMin > L.tMax1) return [{ path: 'levels.tMaxMin', code: 'attemptTime' }]
  // at the highest level the hold time is the longest and the allowed time is the shortest
  const top = levelThresholds(L.Lmax, L)
  if (top.tHold >= top.tMax) return [{ path: 'levels.dTHold', code: 'holdTooLong' }]
  return []
}

/** The same checks as on the server; an empty list — the settings can be saved */
export function validateSettings(s: ExerciseSettings): SettingsError[] {
  return [
    ...(s.exercises.length === 0 ? [{ path: 'exercises', code: 'noExercises' as const }] : []),
    ...rangeErrors(s, [...ISOLATION_FIELDS, ...RANGE_FIELDS]),
    ...(Object.entries(s.perExercise ?? {}) as [ExerciseId, ExerciseConfig][]).flatMap(([exercise, c]) =>
      configErrors(c).map((e) => ({ ...e, exercise })),
    ),
  ]
}
