/** Specialist dashboard helpers without Vue: journal grouping, CSV export, data for the charts */
import { EXERCISE_LIST, EXERCISES, metricInfo } from '@/exercises/definitions'
import { isAngle, toReportUnits } from '@/exercises/report'
import { localeTag, t } from '@/i18n'
import { FINGERS, type Finger } from '@/model/config'
import { localDay } from '@/utils/profileFormat'
import type {
  CalibrationRecord,
  ExerciseId,
  PlayingHand,
  RangeKey,
  SeriesRecord,
  SeriesReport,
} from '@/types/exercise'
import type { PatientAlert } from '@/types/therapist'

/** Number in the UI language; null — a dash */
export function num(v: number | null | undefined, digits = 0): string {
  if (v === null || v === undefined) return '—'
  return v.toLocaleString(localeTag(), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

type AmplitudeUnit = SeriesReport['amplitudeUnit']

/** Amplitude in the units shown to the specialist: degrees, fractions of s, per cent of the distance or of the frame */
export function formatAmplitude(v: number | null, unit: AmplitudeUnit): string {
  if (v === null) return '—'
  return unit === 'deg' ? `${num(v)}°` : unit === 's' ? num(v, 2) : `${num(v * 100)} %`
}

export const unitOf = (metric: RangeKey): AmplitudeUnit => {
  const { kind } = metricInfo(metric)
  return isAngle(kind)
    ? 'deg'
    : kind === 'depth'
      ? 'depth'
      : kind === 'position'
        ? 'frame'
        : 's'
}

/** Metric symbol as in the thesis: d₂, O, Φ₃; the rotation is named together with the hand and direction */
export function metricLabel(metric: RangeKey): string {
  const [r, hand, direction] = metric.split('_')
  if (hand) return `${r}: ${t(`therapist.journal.hands.${hand}`)}, ${t(`therapist.journal.directions.${direction}`)}`
  return metric.replace('Phi', 'Φ').replace(/\d/, (d) => '₀₁₂₃₄₅'[Number(d)]!)
}

/** Name of the exercise; the game is added if several exercises have the same name */
export function exerciseTitle(id: ExerciseId): string {
  const def = EXERCISES[id]
  if (!def) return id
  const shared = EXERCISE_LIST.filter((e) => e.title === def.title).length > 1
  return shared ? `${def.title} (${def.gameTitle})` : def.title
}

/** Thresholds below which the results of a series may be distorted by the conditions rather than by the hand */
export const MIN_DETECTION_PCT = 80
export const MIN_FPS = 15

/** Low tracking quality: the hand was often not recognised or the frames were processed too rarely */
export const lowQuality = (s: Pick<SeriesReport, 'detectionRatePct' | 'meanFps'>): boolean =>
  s.detectionRatePct < MIN_DETECTION_PCT || s.meanFps < MIN_FPS

/**
 * Result line of the games that help the patient: "Returned: 8 of 10, with help: 3", "Cut: 22 of 30, with the helper: 6.
 * Ended: bomb", "Filled: 7 of 10, with help: 2. Rotation: 48° on average"; null — the game gives no help
 */
export function assistedText(
  s: Pick<SeriesReport, 'exerciseId' | 'successes' | 'attempts' | 'assistedCount' | 'endReason' | 'sides' | 'meanAmplitude'>,
): string | null {
  // with both hands the help is shown for each side (sidesText)
  if (s.assistedCount === undefined || s.sides) return null
  const params = { x: s.successes, y: s.attempts, n: s.assistedCount }
  if (s.exerciseId === 'water') return t('therapist.journal.filledOf', { ...params, a: formatAmplitude(s.meanAmplitude, 'deg') })
  const text = t(s.exerciseId === 'fruits' ? 'therapist.journal.cutOf' : 'therapist.journal.assistedOf', params)
  return s.endReason ? `${text}. ${t('therapist.journal.endReason')}: ${t(`therapist.journal.ends.${s.endReason}`)}` : text
}

/** Result of each side in a game played with both hands: "Left: 9 of 15 (help: 3). Right: 14 of 15" */
export function sidesText(s: Pick<SeriesReport, 'sides'>): string | null {
  if (!s.sides) return null
  const one = (side: PlayingHand) => {
    const { own, attempts, assisted } = s.sides![side]
    const text = `${t(`therapist.journal.sides.${side}`)}: ${t('common.xOfY', { x: own, y: attempts })}`
    return assisted > 0 ? `${text} (${t('therapist.journal.sides.help', { n: assisted })})` : text
  }
  return `${one('left')}. ${one('right')}`
}

/** Means of one side: "2.4 s, straightness of the way 82 %"; the side is named as in sidesText */
export function sideMeansText(s: Pick<SeriesReport, 'sides'>, side: PlayingHand): string | null {
  if (!s.sides) return null
  const { meanReachTimeS, meanPathEfficiency } = s.sides[side]
  return t('therapist.journal.sides.means', {
    side: t(`therapist.journal.sides.${side}`),
    time: num(meanReachTimeS, 1),
    path: meanPathEfficiency === null ? '—' : `${num(meanPathEfficiency * 100)} %`,
  })
}

/** Sessions: series grouped by the local day, in the order of the list */
export function groupByDay(
  series: readonly SeriesRecord[],
): { day: string; series: SeriesRecord[] }[] {
  const out: { day: string; series: SeriesRecord[] }[] = []
  for (const s of series) {
    const day = new Date(s.startedAt).toLocaleDateString('sv') // YYYY-MM-DD
    const last = out[out.length - 1]
    if (last?.day === day) last.series.push(s)
    else out.push({ day, series: [s] })
  }
  return out
}

/** Mean isolation of each finger in a series (isolated movements) */
export function isolationByFinger(s: SeriesRecord): Partial<Record<Finger, number>> {
  const sums: Partial<Record<Finger, { sum: number; n: number }>> = {}
  for (const r of s.repetitions ?? []) {
    if (r.target === null || r.isolation === null) continue
    const a = (sums[r.target] ??= { sum: 0, n: 0 })
    a.sum += r.isolation
    a.n++
  }
  const out: Partial<Record<Finger, number>> = {}
  for (const [k, a] of Object.entries(sums)) out[Number(k) as Finger] = a.sum / a.n
  return out
}

/**
 * Total flexion Φ_k of each finger and the mean over the fingers Φ̄, degrees, averaged over the repetitions of a series
 * (at the moment of the largest movement); null — the series has no joint angles.
 */
export function flexionByFinger(s: SeriesRecord): { fingers: Record<Finger, number>; mean: number } | null {
  const reps = (s.repetitions ?? []).flatMap((r) => (r.jointAnglesDeg?.length === 5 ? [r.jointAnglesDeg] : []))
  if (reps.length === 0) return null
  const fingers = {} as Record<Finger, number>
  for (const k of FINGERS) {
    fingers[k] = reps.reduce((sum, a) => sum + a[k - 1]!.reduce((x, y) => x + y, 0), 0) / reps.length
  }
  return { fingers, mean: FINGERS.reduce((sum, k) => sum + fingers[k], 0) / FINGERS.length }
}

const TREND_METRICS = {
  successRatePct: (s: SeriesRecord) => s.successRatePct,
  maxAmplitude: (s: SeriesRecord) => s.maxAmplitude,
  frequencyHz: (s: SeriesRecord) => s.frequencyHz,
  rhythmCvPct: (s: SeriesRecord) => s.rhythmCvPct,
  level: (s: SeriesRecord) => s.endLevel as number | null,
}
export type TrendMetric = keyof typeof TREND_METRICS

export interface ExerciseTrend {
  exercise: ExerciseId
  unit: AmplitudeUnit
  series: number
  days: number
  /** Mean of the first and of the last training day; null — no data */
  first: Record<TrendMetric, number | null>
  last: Record<TrendMetric, number | null>
}

/** First and last training day of each exercise; series with low tracking quality are left out */
export function trends(series: readonly SeriesRecord[]): ExerciseTrend[] {
  return EXERCISE_LIST.flatMap(({ id }) => {
    const all = series.filter((s) => s.exerciseId === id)
    if (all.length === 0) return []
    const good = all
      .filter((s) => !lowQuality(s))
      .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt))
    const days = groupByDay(good)
    const averages = (list: SeriesRecord[] = []) =>
      Object.fromEntries(
        Object.entries(TREND_METRICS).map(([key, value]) => {
          const v = list.map(value).filter((x): x is number => x !== null)
          return [key, v.length ? v.reduce((a, b) => a + b, 0) / v.length : null]
        }),
      ) as Record<TrendMetric, number | null>
    return [{
      exercise: id,
      unit: all[0]!.amplitudeUnit,
      series: all.length,
      days: groupByDay([...all].sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt))).length,
      first: averages(days[0]?.series),
      last: averages(days.length > 1 ? days[days.length - 1]!.series : []),
    }]
  })
}

/** Text of an alert about a patient */
export const alertText = (a: PatientAlert): string =>
  t(`therapist.alerts.${a.type}`, { n: a.value ?? 0, name: a.exercises.map(exerciseTitle).join(', ') })

/** Save a text file from the browser */
export function downloadCsv(series: readonly SeriesRecord[], patientName: string): void {
  const url = URL.createObjectURL(new Blob([journalCsv(series)], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `${patientName.replace(/[^\p{L}\p{N}]+/gu, '_')}_${localDay()}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

/** Calibration history of a metric in report units (degrees, fractions of s) */
export function rangeHistory(
  calibrations: readonly CalibrationRecord[],
  metric: RangeKey,
): { t: number; xr: number; xg: number }[] {
  return calibrations.flatMap((c) => {
    const r = c.ranges[metric]
    return r
      ? [
          {
            t: Date.parse(c.createdAt),
            xr: toReportUnits(metric, r.xr),
            xg: toReportUnits(metric, r.xg),
          },
        ]
      : []
  })
}

/** Cell for a ";"-separated CSV; text that a spreadsheet would take for a formula is neutralised */
function cell(v: string | number | null): string {
  if (v === null) return ''
  // decimal separator of the UI language, without grouping, so that Excel recognises numbers
  if (typeof v === 'number')
    return v.toLocaleString(localeTag(), { useGrouping: false, maximumFractionDigits: 4 })
  const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v
  return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

const SIDES = ['left', 'right'] as const
const SIDE_COLUMNS = ['attempts', 'own', 'assisted', 'meanReachTimeS', 'meanPathEfficiency'] as const

/** Journal as CSV: UTF-8 with BOM and ";" — opens correctly in Excel with the Ukrainian or German locale */
export function journalCsv(series: readonly SeriesRecord[]): string {
  const col = (key: string) => t(`therapist.journal.${key}`)
  const header = [
    col('date'),
    col('exercise'),
    col('attempts'),
    col('successes'),
    col('successRate'),
    col('meanAmplitude'),
    col('maxAmplitude'),
    col('unit'),
    col('frequency'),
    col('rhythm'),
    col('hold'),
    col('isolation'),
    col('range'),
    col('startLevel'),
    col('endLevel'),
    col('duration'),
    col('detection'),
    col('fps'),
    col('quality'),
    col('fillError'),
    col('assisted'),
    col('playingHand'),
    col('endReason'),
    col('helperShare'),
    ...SIDES.flatMap((side) => SIDE_COLUMNS.map((c) => `${col(`sides.${side}`)}: ${col(`sides.${c}`)}`)),
  ]
  const rows = series.map((s) => [
    new Date(s.startedAt).toLocaleString('sv'),
    exerciseTitle(s.exerciseId),
    s.attempts,
    s.successes,
    s.successRatePct,
    s.meanAmplitude,
    s.maxAmplitude,
    t(`therapist.units.${s.amplitudeUnit}`),
    s.frequencyHz,
    s.rhythmCvPct,
    s.meanHoldTimeS,
    s.meanIsolation,
    s.ranges.map((r) => `${metricLabel(r.metric)}: ${num(r.xr, 2)} → ${num(r.xg, 2)}`).join(', '),
    s.startLevel,
    s.endLevel,
    s.activeDurationMin,
    s.detectionRatePct,
    s.meanFps,
    t(lowQuality(s) ? 'therapist.quality.low' : 'therapist.quality.ok'),
    s.meanFillError ?? null,
    s.assistedCount ?? null,
    s.playingHand ? t(`therapist.journal.hands.${s.playingHand}`) : null,
    s.endReason ? t(`therapist.journal.ends.${s.endReason}`) : null,
    s.helperShare ?? null,
    ...SIDES.flatMap((side) => SIDE_COLUMNS.map((c) => s.sides?.[side][c] ?? null)),
  ])
  return '﻿' + [header, ...rows].map((r) => r.map(cell).join(';')).join('\r\n') + '\r\n'
}
