import { isAxiosError } from 'axios'
import { api } from './api'
import { DEFAULT_EXERCISE_SETTINGS, EXERCISES } from '@/exercises/definitions'
import type {
  ExerciseConfig,
  ExerciseId,
  ExercisePlan,
  ExerciseSettings,
  SeriesRecord,
  SeriesReport,
} from '@/types/exercise'
import { localDay } from '@/utils/profileFormat'
import { isRecord, unexpectedResponse } from './response_guard'

/** Settings from the server; fields that are missing there have default values */
export function withDefaultSettings(s: Partial<ExerciseSettings>): ExerciseSettings {
  const d = structuredClone(DEFAULT_EXERCISE_SETTINGS)
  return {
    ...d,
    ...s,
    levels: { ...d.levels, ...s.levels },
    isolationMin: { ...d.isolationMin, ...s.isolationMin },
    dxMin: { ...d.dxMin, ...s.dxMin },
  }
}

/** Settings for one exercise: its own series length, pace and levels instead of the common ones */
export function settingsFor(s: ExerciseSettings, id: ExerciseId): ExerciseSettings {
  const own: Partial<ExerciseConfig> = s.perExercise?.[id] ?? {}
  const repetitionsPerSeries = EXERCISES[id]?.defaultRepetitions ?? s.repetitionsPerSeries
  return { ...s, repetitionsPerSeries, ...own, levels: { ...s.levels, ...own.levels } }
}

/** Series reports and exercise settings. Contract — docs/api-exercise.md */
export const ExerciseService = {
  /** POST /api/exercise-series — saving a series report (numerical metrics only) */
  async saveSeries(report: SeriesReport): Promise<SeriesRecord> {
    const response = await api.post<unknown>('/exercise-series', report)
    if (!isRecord(response.data) || typeof response.data.id === 'undefined') {
      throw unexpectedResponse('/exercise-series', response.data)
    }
    return response.data as unknown as SeriesRecord
  },

  /** GET /api/exercise-series/my — series of the current patient, from newest to oldest */
  async mySeries(): Promise<SeriesRecord[]> {
    try {
      const response = await api.get<unknown>('/exercise-series/my')
      if (response.data === null || response.data === undefined || response.data === '') return []
      if (!Array.isArray(response.data)) throw unexpectedResponse('/exercise-series/my', response.data)
      return response.data as SeriesRecord[]
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 404) return []
      throw error
    }
  },

  /** GET /api/v1/patients/me/plan — plan for today; empty if the specialist has not made one */
  async myPlan(): Promise<ExercisePlan> {
    const { data } = await api.get<ExercisePlan>('/v1/patients/me/plan', { params: { date: localDay() } })
    return data
  },

  /** GET /api/exercise-settings/my — settings set by the specialist; defaults if there are none yet */
  async mySettings(): Promise<ExerciseSettings> {
    try {
      const response = await api.get<unknown>('/exercise-settings/my')
      if (response.data !== null && response.data !== undefined && response.data !== '' && !isRecord(response.data)) {
        throw unexpectedResponse('/exercise-settings/my', response.data)
      }
      const s = (response.data ?? {}) as Partial<ExerciseSettings>
      return withDefaultSettings(s)
    } catch (error) {
      console.warn('Exercise settings unavailable, using defaults', error)
      return structuredClone(DEFAULT_EXERCISE_SETTINGS)
    }
  },
}
