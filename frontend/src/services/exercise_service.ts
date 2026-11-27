import { isAxiosError } from 'axios'
import { api } from './api'
import { DEFAULT_EXERCISE_SETTINGS } from '@/exercises/definitions'
import type { ExerciseId, ExerciseSettings, SeriesRecord, SeriesReport } from '@/types/exercise'
import { isRecord, unexpectedResponse } from './response_guard'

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

  /** GET /api/exercise-settings/my — settings set by the specialist; defaults if there are none yet */
  async mySettings(): Promise<ExerciseSettings> {
    try {
      const response = await api.get<unknown>('/exercise-settings/my')
      if (response.data !== null && response.data !== undefined && response.data !== '' && !isRecord(response.data)) {
        throw unexpectedResponse('/exercise-settings/my', response.data)
      }
      const s = (response.data ?? {}) as Partial<ExerciseSettings>
      // exercises without a game are replaced: opposition → "Code Lock", isolated movements (piano) → "Arkanoid"
      const replaced: Partial<Record<ExerciseId, ExerciseId>> = { opposition: 'keypad', isolatedFinger: 'arkanoid' }
      if (s.exercises) s.exercises = [...new Set(s.exercises.map((e) => replaced[e] ?? e))]
      return {
        ...DEFAULT_EXERCISE_SETTINGS,
        ...s,
        levels: { ...DEFAULT_EXERCISE_SETTINGS.levels, ...s.levels },
        isolationMin: { ...DEFAULT_EXERCISE_SETTINGS.isolationMin, ...s.isolationMin },
        dxMin: { ...DEFAULT_EXERCISE_SETTINGS.dxMin, ...s.dxMin },
      }
    } catch (error) {
      console.warn('Exercise settings unavailable, using defaults', error)
      return structuredClone(DEFAULT_EXERCISE_SETTINGS)
    }
  },
}
