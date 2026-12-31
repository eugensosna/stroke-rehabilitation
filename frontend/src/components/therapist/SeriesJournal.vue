<script setup lang="ts">
// Session journal: series grouped by day with the metrics of table 2.2; a row expands to its repetitions
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import EmptyState from '@/components/user-profile/EmptyState.vue'
import { EXERCISE_LIST } from '@/exercises/definitions'
import { localeTag } from '@/i18n'
import { assistedText, downloadCsv, exerciseTitle, formatAmplitude, groupByDay, lowQuality, metricLabel, MIN_DETECTION_PCT, MIN_FPS, num, sideMeansText, sidesText, unitOf } from '@/utils/journal'
import type { ExerciseId, RepetitionReport, SeriesRecord } from '@/types/exercise'

const props = defineProps<{ series: SeriesRecord[]; patientName: string }>()
const { t } = useI18n()

const exercise = ref<ExerciseId | ''>('')
const filtered = computed(() => props.series.filter((s) => !exercise.value || s.exerciseId === exercise.value))
const days = computed(() => groupByDay(filtered.value))
const expanded = ref<number | null>(null)

const day = (iso: string) =>
  new Date(`${iso}T00:00`).toLocaleDateString(localeTag(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const time = (iso: string) => new Date(iso).toLocaleTimeString(localeTag(), { hour: '2-digit', minute: '2-digit' })
const pct = (v: number | null) => (v === null ? '—' : `${num(v)} %`)

const COLUMNS = [
  'time', 'exercise', 'result', 'amplitude', 'frequency', 'rhythm', 'hold', 'isolation', 'range', 'level', 'duration', 'detection', 'fps',
] as const

/** Joint angles of the target finger (or of all fingers if there is none) at the moment of the largest movement */
function angles(r: RepetitionReport): string {
  if (!r.jointAnglesDeg) return '—'
  const list = r.target ? [r.target] : [1, 2, 3, 4, 5]
  return list.map((k) => `${t(`fingers.${k}`)}: ${r.jointAnglesDeg![k - 1]!.map((a) => `${num(a)}°`).join(' / ')}`).join('; ')
}

/** Games played with both hands: "left, 2.4 s, 82 %" */
function sideOfRepetition(r: RepetitionReport): string {
  const parts = [t(`therapist.journal.sides.${r.side}`)]
  if (r.reachTimeS !== undefined) parts.push(`${num(r.reachTimeS, 1)} ${t('therapist.units.sec')}`)
  if (typeof r.pathEfficiency === 'number') parts.push(pct(r.pathEfficiency * 100))
  return parts.join(', ')
}

const signed = (v: number) => (Math.round(v) > 0 ? `+${num(v)}` : num(v))

const control =
  'h-11 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 disabled:opacity-60 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90'
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center gap-3">
      <label class="flex items-center gap-3 text-sm text-gray-700 dark:text-gray-300">
        {{ t('therapist.journal.exercise') }}
        <select v-model="exercise" :class="control">
          <option value="">{{ t('therapist.journal.all') }}</option>
          <option v-for="e in EXERCISE_LIST" :key="e.id" :value="e.id">{{ exerciseTitle(e.id) }}</option>
        </select>
      </label>
      <button type="button" :class="[control, 'ml-auto']" :disabled="filtered.length === 0" data-testid="export-journal" @click="downloadCsv(filtered, patientName)">
        {{ t('therapist.journal.export') }}
      </button>
    </div>

    <EmptyState v-if="filtered.length === 0" :title="t('therapist.noSeries')" :text="t('therapist.noSeriesText')" />
    <div v-else class="overflow-x-auto rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]">
      <table class="w-full text-left text-sm text-gray-700 dark:text-gray-300" data-testid="journal">
        <thead class="border-b border-gray-200 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
          <tr>
            <th v-for="c in COLUMNS" :key="c" scope="col" class="px-3 py-3 align-bottom font-medium">{{ t(`therapist.journal.${c}`) }}</th>
          </tr>
        </thead>
        <tbody v-for="d in days" :key="d.day">
          <tr class="bg-gray-50 dark:bg-white/[0.03]">
            <th :colspan="COLUMNS.length" scope="rowgroup" class="px-3 py-2 font-medium text-gray-800 dark:text-white/90">{{ day(d.day) }}</th>
          </tr>
          <template v-for="s in d.series" :key="s.id">
            <tr
              class="border-t border-gray-100 whitespace-nowrap dark:border-gray-800"
              :class="{ 'bg-warning-50 dark:bg-warning-500/10': lowQuality(s) }"
              :data-testid="lowQuality(s) ? 'low-quality' : undefined"
            >
              <td class="px-3 py-2.5">
                <button
                  type="button"
                  class="text-brand-600 underline underline-offset-2 dark:text-brand-400"
                  :aria-expanded="expanded === s.id"
                  :aria-label="t('therapist.journal.details')"
                  @click="expanded = expanded === s.id ? null : s.id"
                >
                  {{ time(s.startedAt) }}
                </button>
              </td>
              <td class="min-w-40 px-3 py-2.5 whitespace-normal">
                {{ exerciseTitle(s.exerciseId) }}
                <span
                  v-if="lowQuality(s)"
                  class="block text-xs font-medium text-warning-700 dark:text-warning-400"
                  :title="t('therapist.quality.rule', { pct: MIN_DETECTION_PCT, n: MIN_FPS })"
                >
                  ⚠ {{ t('therapist.quality.low') }}
                </span>
              </td>
              <td class="px-3 py-2.5">{{ s.successes }} / {{ s.attempts }} ({{ pct(s.successRatePct) }})
                <span v-if="assistedText(s)" class="block text-xs font-medium" data-testid="assisted">{{ assistedText(s) }}</span>
                <template v-if="s.sides">
                  <span class="block text-xs font-medium" data-testid="sides">{{ sidesText(s) }}</span>
                  <span v-for="side in (['left', 'right'] as const)" :key="side" class="block text-xs" :title="t('therapist.journal.sides.note')">{{ sideMeansText(s, side) }}</span>
                </template>
                <span v-if="typeof s.meanFillError === 'number'" class="block text-xs">{{ t('therapist.journal.fillErrorMean', { n: num(s.meanFillError * 100) }) }}</span>
                <span v-if="s.playingHand" class="block text-xs" data-testid="playing-hand">
                  {{ t('therapist.journal.playingHand') }}: {{ t(`therapist.journal.hands.${s.playingHand}`) }}
                </span>
                <span v-if="s.helperShare !== undefined" class="block text-xs">{{ t('therapist.journal.helperShare') }}: {{ num(s.helperShare) }}</span>
              </td>
              <td class="px-3 py-2.5" :title="s.ranges.some((r) => r.metric === 'Y') ? t('therapist.journal.trunkNote') : undefined">{{ formatAmplitude(s.meanAmplitude, s.amplitudeUnit) }} / {{ formatAmplitude(s.maxAmplitude, s.amplitudeUnit) }}</td>
              <td class="px-3 py-2.5">{{ num(s.frequencyHz, 2) }}</td>
              <td class="px-3 py-2.5">{{ pct(s.rhythmCvPct) }}</td>
              <td class="px-3 py-2.5">{{ num(s.meanHoldTimeS, 1) }}</td>
              <td class="px-3 py-2.5">{{ pct(s.meanIsolation === null ? null : s.meanIsolation * 100) }}</td>
              <td class="px-3 py-2.5">
                <div v-for="r in s.ranges" :key="r.metric">
                  {{ metricLabel(r.metric) }}: {{ formatAmplitude(r.xr, unitOf(r.metric)) }} → {{ formatAmplitude(r.xg, unitOf(r.metric)) }}
                </div>
              </td>
              <td class="px-3 py-2.5">{{ s.startLevel }} → {{ s.endLevel }}</td>
              <td class="px-3 py-2.5">{{ num(s.activeDurationMin, 1) }}</td>
              <td class="px-3 py-2.5" :class="{ 'font-semibold': s.detectionRatePct < MIN_DETECTION_PCT }">{{ pct(s.detectionRatePct) }}</td>
              <td class="px-3 py-2.5" :class="{ 'font-semibold': s.meanFps < MIN_FPS }">{{ num(s.meanFps) }}</td>
            </tr>
            <tr v-if="expanded === s.id" data-testid="repetitions">
              <td :colspan="COLUMNS.length" class="bg-gray-50 px-6 py-4 dark:bg-white/[0.02]">
                <p v-if="!s.repetitions?.length">{{ t('therapist.journal.noRepetitions') }}</p>
                <table v-else class="w-full text-xs">
                  <thead class="text-gray-500 dark:text-gray-400">
                    <tr>
                      <th v-for="c in ['rep', 'finger', 'repResult', 'levelOne', 'amplitudeOne', 'hold', 'isolation', 'angles']" :key="c" scope="col" class="py-1 pr-4 font-medium">
                        {{ t(`therapist.journal.${c}`) }}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="r in s.repetitions" :key="r.index">
                      <td class="py-1 pr-4">{{ r.index }}</td>
                      <td class="py-1 pr-4">{{ r.target ? t(`fingers.${r.target}`) : '—' }}</td>
                      <td class="py-1 pr-4" :class="r.success ? 'text-success-700 dark:text-success-500' : 'text-error-600 dark:text-error-500'">
                        {{ r.success ? t(r.assisted ? 'therapist.journal.okAssisted' : 'therapist.journal.ok') : t(r.failReason === 'cactus' ? 'therapist.journal.cactus' : 'therapist.journal.failed') }}
                        <span v-if="r.side" class="block text-gray-600 dark:text-gray-400">{{ sideOfRepetition(r) }}</span>
                        <span v-if="r.fillError !== undefined" class="block text-gray-600 dark:text-gray-400">{{ t('therapist.journal.fillOfRep', { e: signed(r.fillError * 100), n: r.pourCount }) }}</span>
                      </td>
                      <td class="py-1 pr-4">{{ r.level }}</td>
                      <td class="py-1 pr-4">{{ formatAmplitude(r.amplitude, s.amplitudeUnit) }}<span v-if="r.amplitudeY !== undefined" :title="t('therapist.journal.amplitudeXY')"> ↔ / {{ formatAmplitude(r.amplitudeY, s.amplitudeUnit) }} ↕</span></td>
                      <td class="py-1 pr-4">{{ num(r.holdTimeS, 1) }}</td>
                      <td class="py-1 pr-4">{{ pct(r.isolation === null ? null : r.isolation * 100) }}</td>
                      <td class="py-1 whitespace-normal">{{ angles(r) }}</td>
                    </tr>
                  </tbody>
                </table>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>
  </div>
</template>
