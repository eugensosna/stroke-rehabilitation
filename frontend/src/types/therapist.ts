// Specialist dashboard. Contract — docs/api-exercise.md.
import type { CalibrationRecord, ExerciseId } from './exercise'

/** What the specialist should pay attention to */
export interface PatientAlert {
  type: 'EXERCISE_UNAVAILABLE' | 'INACTIVE' | 'PLAN_MISSED' | 'SUCCESS_DROP'
  exercises: ExerciseId[]
  /** Days without training, completed share of the plan (%) or drop of the success rate (points) */
  value: number | null
}

/** Patient in the specialist's list */
export interface PatientSummary {
  id: number
  fullName: string
  email: string
  /** When the patient granted access */
  assignedAt: string
  /** Start of the latest series; null — no series yet */
  lastSeriesAt: string | null
  /** Days with training among the last 7 days */
  sessionsLast7Days: number
  seriesLast7Days: number
  /** Planned series of the last 7 days (today included) and how many of them are completed */
  plannedLast7Days: number
  plannedDoneLast7Days: number
  /** Share of successful attempts for the last 7 days, % */
  successRatePct: number | null
  /** Latest calibration */
  calibration: CalibrationRecord | null
  alerts: PatientAlert[]
}

/** Temporary single-use invitation code for a patient */
export interface Invitation {
  code: string
  expiresAt: string
}

/** What the patient sees before accepting an invitation */
export interface InvitationInfo {
  specialistName: string
  expiresAt: string
}

/** Specialist who has access to the data of the current patient */
export interface TherapistInfo {
  id: number
  fullName: string
  email: string
  assignedAt: string
}
