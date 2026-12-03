import { isAxiosError } from 'axios'
import { api } from './api'
import { withDefaultSettings } from './exercise_service'
import { browserTimezone } from '@/utils/profileFormat'
import type { CalibrationRecord, ExercisePlan, ExerciseSettings, PlanItem, SeriesRecord } from '@/types/exercise'
import type { Invitation, InvitationInfo, PatientSummary, TherapistInfo } from '@/types/therapist'

/** The server returns at most this many series per request */
export const MAX_SERIES = 1000

/** Specialist dashboard (role SPECIALIST). Contract — docs/api-exercise.md */
export const TherapistService = {
  async patients(): Promise<PatientSummary[]> {
    return (
      await api.get<PatientSummary[]>('/v1/specialists/patients', { params: { tz: browserTimezone() } })
    ).data
  },

  async patient(id: number): Promise<PatientSummary> {
    return (
      await api.get<PatientSummary>(`/v1/specialists/patients/${id}`, {
        params: { tz: browserTimezone() },
      })
    ).data
  },

  /** Temporary code with which a patient grants access */
  async invite(): Promise<Invitation> {
    return (await api.post<Invitation>('/v1/specialists/invitations')).data
  },

  /** Series reports from newest to oldest */
  async series(id: number, from: Date | null, to: Date | null = null): Promise<SeriesRecord[]> {
    const params = { from: from?.toISOString(), to: to?.toISOString() }
    return (
      await api.get<SeriesRecord[]>(`/v1/patients/${id}/sessions`, { params, timeout: 30_000 })
    ).data
  },

  /** Calibration history from oldest to newest */
  async calibrations(id: number): Promise<CalibrationRecord[]> {
    return (await api.get<CalibrationRecord[]>(`/v1/patients/${id}/calibrations`)).data
  },

  /** Settings of the patient; `isDefault` — the specialist has not set them yet */
  async settings(id: number): Promise<{ settings: ExerciseSettings; isDefault: boolean }> {
    try {
      const { data } = await api.get<Partial<ExerciseSettings>>(`/v1/patients/${id}/exercise-configs`)
      return { settings: withDefaultSettings(data), isDefault: false }
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 404)
        return { settings: withDefaultSettings({}), isDefault: true }
      throw error
    }
  },

  async saveSettings(id: number, settings: ExerciseSettings): Promise<void> {
    await api.put(`/v1/patients/${id}/exercise-configs`, settings)
  },

  /** Plan in force on the given day (YYYY-MM-DD) */
  async plan(id: number, date: string): Promise<ExercisePlan> {
    return (await api.get<ExercisePlan>(`/v1/patients/${id}/plan`, { params: { date } })).data
  },

  async savePlan(id: number, date: string, items: PlanItem[]): Promise<ExercisePlan> {
    return (
      await api.put<ExercisePlan>(`/v1/patients/${id}/plan`, { date, items }, { params: { tz: browserTimezone() } })
    ).data
  },
}

/** Access to the data of the current patient: the patient grants and revokes it */
export const MyTherapistsService = {
  async list(): Promise<TherapistInfo[]> {
    return (await api.get<TherapistInfo[]>('/v1/patients/me/specialists')).data
  },

  async grant(email: string): Promise<TherapistInfo> {
    return (await api.post<TherapistInfo>('/v1/patients/me/specialists', { email })).data
  },

  async revoke(therapistId: number): Promise<void> {
    await api.delete(`/v1/patients/me/specialists/${therapistId}`)
  },

  /** Who invites: shown before the patient grants access */
  async invitation(code: string): Promise<InvitationInfo> {
    return (await api.get<InvitationInfo>(`/v1/invitations/${encodeURIComponent(code)}`)).data
  },

  async accept(code: string): Promise<TherapistInfo> {
    return (await api.post<TherapistInfo>(`/v1/invitations/${encodeURIComponent(code)}/accept`)).data
  },
}
