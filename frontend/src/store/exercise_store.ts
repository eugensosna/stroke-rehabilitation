import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { sessionStartLevel } from '@/model/adaptation'
import { metricInfo } from '@/exercises/definitions'
import { isAngle } from '@/exercises/report'
import { effectiveRanges, withCurrentDxMin } from '@/exercises/calibration'
import { CalibrationService } from '@/services/calibration_service'
import { ExerciseService, settingsFor } from '@/services/exercise_service'
import { isConsentRequired } from '@/services/privacy_service'
import { currentEmail } from '@/utils/role'
import { t } from '@/i18n'
import type { CalibrationRecord, ControlMetric, ExerciseId, ExercisePlan, ExerciseSettings, SeriesRecord } from '@/types/exercise'

const SESSION_KEY = 'calibratedThisSession'

/**
 * Patient exercise state: settings from the specialist, calibration, previous series.
 * "Session" is the browser session: calibration is required before the first exercise after sign-in.
 */
export const useExerciseStore = defineStore('exercise', () => {
  const settings = ref<ExerciseSettings | null>(null)
  /** Plan for today */
  const plan = ref<ExercisePlan>({ date: null, items: [] })
  const calibration = ref<CalibrationRecord | null>(null)
  const series = ref<SeriesRecord[]>([])
  const loading = ref(false)
  const loadError = ref<string | null>(null)
  const calibratedThisSession = ref(sessionStorage.getItem(SESSION_KEY) === '1')
  let loaded: Promise<void> | null = null
  /** For whom the data was loaded (null — a guest): another user must not see or use it */
  let owner = currentEmail()

  function reset() {
    settings.value = null
    plan.value = { date: null, items: [] }
    calibration.value = null
    series.value = []
    calibratedThisSession.value = false
    sessionStorage.removeItem(SESSION_KEY)
  }

  /** Loading settings, the latest calibration and series (once per page session) */
  function load(force = false): Promise<void> {
    const user = currentEmail()
    if (loaded && !force && owner === user) return loaded
    // a guest who signs in keeps the calibration just made; after another user nothing is left
    if (owner !== null && owner !== user) reset()
    owner = user
    loading.value = true
    loadError.value = null
    loaded = (async () => {
      try {
        const [s, c, list, p] = await Promise.all([
          ExerciseService.mySettings(),
          CalibrationService.latest().catch((e) => {
            console.warn('Calibration unavailable', e)
            return null
          }),
          ExerciseService.mySeries().catch((e) => {
            console.warn('Previous series unavailable', e)
            return [] as SeriesRecord[]
          }),
          ExerciseService.myPlan().catch((e) => {
            console.warn('Exercise plan unavailable', e)
            return { date: null, items: [] } as ExercisePlan
          }),
        ])
        settings.value = s
        if (!calibratedThisSession.value || !calibration.value) calibration.value = c
        series.value = list
        plan.value = p
      } catch (err) {
        console.error(err)
        loadError.value = t('exercise.loadError')
      } finally {
        loading.value = false
      }
    })()
    return loaded
  }

  /** Ranges for the exercises: the patient's calibration or default values if there has been none yet */
  const ranges = computed(() => {
    const own = calibration.value?.ranges
    return effectiveRanges(own && settings.value ? withCurrentDxMin(own, settings.value) : own)
  })
  /** The exercises run on default values (no calibration yet) */
  const usesDefaultRanges = computed(() => calibration.value === null)

  /** A full calibration is needed if there is no previous one */
  const needsFullCalibration = computed(() => calibration.value === null)

  /**
   * Saving the calibration result on the server and a flag for the current session. Without consent nothing is stored,
   * the calibration is used only until the page is closed.
   */
  async function saveCalibration(record: CalibrationRecord): Promise<'saved' | 'consentRequired' | 'error'> {
    calibration.value = record
    calibratedThisSession.value = true
    sessionStorage.setItem(SESSION_KEY, '1')
    try {
      calibration.value = await CalibrationService.save(record)
      return 'saved'
    } catch (err) {
      console.error('Failed to save the calibration', err)
      return isConsentRequired(err) ? 'consentRequired' : 'error'
    }
  }

  /** Level of the first attempt: the last level of the previous session − 1 */
  function startLevel(id: ExerciseId): number {
    const levels = (settings.value ? settingsFor(settings.value, id) : undefined)?.levels ?? { Lmin: 1, Lmax: 10 }
    const last = series.value.find((s) => s.exerciseId === id)
    return sessionStartLevel(last?.endLevel ?? null, levels)
  }

  /** Largest amplitudes of the previous session per metric (model units) — for the short calibration */
  function previousAmplitudes(): Partial<Record<ControlMetric, number>> {
    const out: Partial<Record<ControlMetric, number>> = {}
    const lastDay = series.value[0]?.startedAt?.slice(0, 10)
    if (!lastDay) return out
    for (const s of series.value) {
      if (s.startedAt?.slice(0, 10) !== lastDay) continue
      for (const r of s.repetitions ?? []) {
        if (r.amplitude === null) continue
        const a = isAngle(metricInfo(r.metric).kind) ? (r.amplitude * Math.PI) / 180 : r.amplitude
        out[r.metric] = Math.max(out[r.metric] ?? 0, a)
      }
    }
    return out
  }

  function addSeries(record: SeriesRecord) {
    series.value.unshift(record)
  }

  return {
    settings,
    plan,
    calibration,
    series,
    loading,
    loadError,
    calibratedThisSession,
    needsFullCalibration,
    ranges,
    usesDefaultRanges,
    load,
    saveCalibration,
    startLevel,
    previousAmplitudes,
    addSeries,
  }
})
