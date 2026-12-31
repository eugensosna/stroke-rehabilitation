<script setup lang="ts">
// Summary report for a period: sessions, change of the key metrics, charts. PDF — through the print dialog of the browser
import { computed, onMounted, onUnmounted, provide, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import ExerciseCharts from '@/components/therapist/ExerciseCharts.vue'
import { rangeKeys } from '@/exercises/calibration'
import { EXERCISES } from '@/exercises/definitions'
import { localeTag } from '@/i18n'
import { apiErrorMessage } from '@/services/profile_service'
import { MAX_SERIES, TherapistService } from '@/services/therapist_service'
import { assistedText, downloadCsv, exerciseTitle, formatAmplitude, lowQuality, MIN_DETECTION_PCT, MIN_FPS, num, trends, type ExerciseTrend } from '@/utils/journal'
import { formatDate, localDay } from '@/utils/profileFormat'
import type { CalibrationRecord, ExerciseId, SeriesRecord } from '@/types/exercise'
import type { PatientSummary } from '@/types/therapist'

const props = defineProps<{ id: number }>()
const { t } = useI18n()

// the sheet is white in both themes, so the charts are always light
provide('theme', { isDarkMode: computed(() => false), toggleTheme: () => {} })
const root = document.documentElement
const wasDark = root.classList.contains('dark')
onMounted(() => root.classList.remove('dark'))
onUnmounted(() => root.classList.toggle('dark', wasDark))

const from = ref(localDay(-29))
const to = ref(localDay())
const patient = ref<PatientSummary | null>(null)
const series = ref<SeriesRecord[]>([])
const calibrations = ref<CalibrationRecord[]>([])
const loading = ref(false)
const error = ref<string | null>(null)

const validPeriod = computed(() => !!from.value && !!to.value && from.value <= to.value)

let request = 0
async function load() {
  if (!validPeriod.value) return
  const n = ++request
  const start = new Date(`${from.value}T00:00:00`)
  const end = new Date(`${to.value}T23:59:59.999`)
  loading.value = true
  error.value = null
  try {
    const [p, s, c] = await Promise.all([
      TherapistService.patient(props.id),
      TherapistService.series(props.id, start, end),
      TherapistService.calibrations(props.id),
    ])
    if (n !== request) return // the period has changed
    patient.value = p
    series.value = s.reverse() // from oldest to newest
    calibrations.value = c.filter((x) => new Date(x.createdAt) >= start && new Date(x.createdAt) <= end)
  } catch (e) {
    if (n === request) error.value = apiErrorMessage(e, t('therapist.patient.loadError'))
  } finally {
    if (n === request) loading.value = false
  }
}
watch([() => props.id, from, to], load, { immediate: true })

const rows = computed(() => trends(series.value))
const ofExercise = (id: ExerciseId) => series.value.filter((s) => s.exerciseId === id)
const lowCount = computed(() => series.value.filter(lowQuality).length)

const pct = (v: number | null) => (v === null ? '—' : `${num(v)} %`)
const TREND: { key: keyof ExerciseTrend['first']; title: string; format: (v: number | null, r: ExerciseTrend) => string }[] = [
  { key: 'successRatePct', title: 'therapist.charts.success', format: pct },
  { key: 'maxAmplitude', title: 'therapist.journal.maxAmplitude', format: (v, r) => formatAmplitude(v, r.unit) },
  { key: 'frequencyHz', title: 'therapist.journal.frequency', format: (v) => num(v, 2) },
  { key: 'rhythmCvPct', title: 'therapist.journal.rhythm', format: (v) => num(v) },
  { key: 'level', title: 'therapist.journal.endLevel', format: (v) => num(v, 1) },
]
const dateTime = (iso: string) => new Date(iso).toLocaleString(localeTag(), { dateStyle: 'short', timeStyle: 'short' })

const COLUMNS = ['date', 'exercise', 'result', 'amplitude', 'frequency', 'rhythm', 'hold', 'isolation', 'level', 'duration', 'detection', 'fps'] as const
const control = 'h-11 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 disabled:opacity-60'
const print = () => window.print()
</script>

<template>
  <div class="min-h-screen bg-gray-100 px-4 py-6 text-gray-900 print:min-h-0 print:bg-white print:p-0">
    <div class="mx-auto mb-5 flex max-w-[277mm] flex-wrap items-center gap-3 text-sm print:hidden">
      <router-link :to="`/therapist/patients/${id}`" class="mr-auto text-brand-600 hover:underline">← {{ t('therapist.patient.title') }}</router-link>
      <label class="flex items-center gap-2">{{ t('therapist.report.from') }} <input v-model="from" type="date" :max="to" :class="control" /></label>
      <label class="flex items-center gap-2">{{ t('therapist.report.to') }} <input v-model="to" type="date" :min="from" :class="control" /></label>
      <button type="button" :class="control" :disabled="loading || !series.length" @click="downloadCsv(series, patient!.fullName)">{{ t('therapist.journal.export') }}</button>
      <button
        type="button"
        class="h-11 rounded-lg bg-brand-500 px-4 font-medium text-white hover:bg-brand-600 disabled:opacity-60"
        :disabled="loading || !series.length"
        :title="t('therapist.report.pdfHint')"
        @click="print"
      >
        {{ t('therapist.report.pdf') }}
      </button>
      <p v-if="!validPeriod" class="w-full text-error-600" role="alert">{{ t('therapist.report.badPeriod') }}</p>
    </div>

    <p v-if="error" class="text-center text-sm text-error-600" role="alert">
      {{ error }} <button type="button" class="underline" @click="load">{{ t('common.tryAgain') }}</button>
    </p>
    <p v-else-if="!patient" class="text-center text-sm">{{ t('common.loading') }}</p>
    <div v-else class="overflow-x-auto print:overflow-visible">
      <article class="report mx-auto w-[277mm] space-y-6 bg-white p-[8mm] text-sm print:w-full print:p-0" :class="{ 'opacity-60': loading }" data-testid="report">
        <header>
          <h1 class="text-2xl font-semibold">{{ t('therapist.report.title') }}</h1>
          <p class="mt-1">
            {{ t('therapist.patients.columns.name') }}: <b>{{ patient.fullName }}</b> ·
            {{ t('therapist.report.period', { min: formatDate(`${from}T00:00`), max: formatDate(`${to}T00:00`) }) }} ·
            {{ t('therapist.report.created', { date: formatDate(new Date().toISOString()) }) }}
          </p>
        </header>

        <p v-if="!series.length">{{ t('therapist.noSeries') }}</p>
        <template v-else>
          <p v-if="series.length >= MAX_SERIES" class="font-medium">{{ t('therapist.truncated', { n: MAX_SERIES }) }}</p>
          <section class="break-inside-avoid">
            <h2 class="mb-2 text-lg font-semibold">{{ t('therapist.report.trends') }}</h2>
            <table class="w-full border-collapse text-left" data-testid="report-trends">
              <thead>
                <tr class="border-b border-gray-400">
                  <th class="py-1.5 pr-3">{{ t('therapist.journal.exercise') }}</th>
                  <th class="py-1.5 pr-3">{{ t('therapist.report.volume') }}</th>
                  <th v-for="m in TREND" :key="m.key" class="py-1.5 pr-3">{{ t(m.title) }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in rows" :key="r.exercise" class="border-b border-gray-200">
                  <td class="py-1.5 pr-3">{{ exerciseTitle(r.exercise) }}</td>
                  <td class="py-1.5 pr-3">{{ r.days }} / {{ r.series }}</td>
                  <td v-for="m in TREND" :key="m.key" class="py-1.5 pr-3">{{ m.format(r.first[m.key], r) }} → {{ m.format(r.last[m.key], r) }}</td>
                </tr>
              </tbody>
            </table>
            <p class="mt-2 text-xs text-gray-600">{{ t('therapist.report.trendsNote') }}</p>
          </section>

          <section>
            <h2 class="mb-2 text-lg font-semibold">{{ t('therapist.report.sessions') }}</h2>
            <table class="w-full border-collapse text-left text-xs" data-testid="report-sessions">
              <thead>
                <tr class="border-b border-gray-400">
                  <th v-for="c in COLUMNS" :key="c" class="py-1.5 pr-2 align-bottom">{{ t(`therapist.journal.${c}`) }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="s in series" :key="s.id" class="break-inside-avoid border-b border-gray-200">
                  <td class="py-1 pr-2 whitespace-nowrap">{{ dateTime(s.startedAt) }}<b v-if="lowQuality(s)"> ⚠</b></td>
                  <td class="py-1 pr-2">{{ exerciseTitle(s.exerciseId) }}</td>
                  <td class="py-1 pr-2">{{ s.successes }} / {{ s.attempts }} ({{ pct(s.successRatePct) }})
                    <span v-if="assistedText(s)" class="block">{{ assistedText(s) }}</span>
                    <span v-if="s.playingHand" class="block">{{ t('therapist.journal.playingHand') }}: {{ t(`therapist.journal.hands.${s.playingHand}`) }}</span>
                  </td>
                  <td class="py-1 pr-2">{{ formatAmplitude(s.meanAmplitude, s.amplitudeUnit) }} / {{ formatAmplitude(s.maxAmplitude, s.amplitudeUnit) }}</td>
                  <td class="py-1 pr-2">{{ num(s.frequencyHz, 2) }}</td>
                  <td class="py-1 pr-2">{{ num(s.rhythmCvPct) }}</td>
                  <td class="py-1 pr-2">{{ num(s.meanHoldTimeS, 1) }}</td>
                  <td class="py-1 pr-2">{{ pct(s.meanIsolation === null ? null : s.meanIsolation * 100) }}</td>
                  <td class="py-1 pr-2 whitespace-nowrap">{{ s.startLevel }} → {{ s.endLevel }}</td>
                  <td class="py-1 pr-2">{{ num(s.activeDurationMin, 1) }}</td>
                  <td class="py-1 pr-2">{{ pct(s.detectionRatePct) }}</td>
                  <td class="py-1">{{ num(s.meanFps) }}</td>
                </tr>
              </tbody>
            </table>
            <p v-if="lowCount" class="mt-2 text-xs text-gray-600">
              ⚠ {{ t('therapist.quality.low') }}: {{ t('therapist.quality.rule', { pct: MIN_DETECTION_PCT, n: MIN_FPS }) }}. {{ t('therapist.quality.count', { n: lowCount, total: series.length }) }}
            </p>
          </section>

          <section v-for="r in rows" :key="r.exercise" class="break-before-page">
            <h2 class="mb-2 text-lg font-semibold">{{ exerciseTitle(r.exercise) }}</h2>
            <ExerciseCharts paper :rows="ofExercise(r.exercise)" :calibrations="calibrations" :metrics="rangeKeys(EXERCISES[r.exercise])" />
          </section>
          <p v-if="lowCount" class="text-xs text-gray-600">■ {{ t('therapist.quality.legend') }}</p>
        </template>
      </article>
    </div>
  </div>
</template>

<style>
@page report {
  size: A4 landscape;
  margin: 10mm;
}
@media print {
  .report {
    page: report;
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }
}
</style>
