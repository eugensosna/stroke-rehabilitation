<script setup lang="ts">
// Progress of the metrics of table 2.2 for one exercise: one point per series
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import ExerciseCharts from './ExerciseCharts.vue'
import EmptyState from '@/components/user-profile/EmptyState.vue'
import { rangeKeys } from '@/exercises/calibration'
import { EXERCISE_LIST, EXERCISES } from '@/exercises/definitions'
import { exerciseTitle, lowQuality, metricLabel } from '@/utils/journal'
import type { CalibrationRecord, ExerciseId, RangeKey, SeriesRecord } from '@/types/exercise'

const props = defineProps<{ series: SeriesRecord[]; calibrations: CalibrationRecord[]; from: Date | null }>()
const { t } = useI18n()

/** Exercises with data, the most frequent first */
const exercises = computed(() => {
  const count = (id: ExerciseId) => props.series.filter((s) => s.exerciseId === id).length
  return EXERCISE_LIST.map((e) => e.id).filter((id) => count(id) > 0).sort((a, b) => count(b) - count(a))
})
const selected = ref<ExerciseId | null>(null)
const exercise = computed(() =>
  selected.value && exercises.value.includes(selected.value) ? selected.value : (exercises.value[0] ?? null),
)

/** From oldest to newest */
const rows = computed(() => props.series.filter((s) => s.exerciseId === exercise.value).reverse())
const hasLow = computed(() => rows.value.some(lowQuality))
const inPeriod = computed(() =>
  props.calibrations.filter((c) => Date.parse(c.createdAt) >= (props.from?.getTime() ?? 0)),
)

// calibration range of one control metric of the exercise
const metrics = computed<RangeKey[]>(() =>
  exercise.value
    ? rangeKeys(EXERCISES[exercise.value]).filter((m) => props.calibrations.some((c) => c.ranges[m]))
    : [],
)
const metric = ref<RangeKey | null>(null)
watch(metrics, (list) => {
  if (!metric.value || !list.includes(metric.value)) metric.value = list[0] ?? null
}, { immediate: true })

const select =
  'h-11 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90'
</script>

<template>
  <EmptyState v-if="!exercise" :title="t('therapist.noSeries')" :text="t('therapist.noSeriesText')" />
  <div v-else class="space-y-4">
    <label class="flex flex-wrap items-center gap-3 text-sm text-gray-700 dark:text-gray-300">
      {{ t('therapist.journal.exercise') }}
      <select :value="exercise" :class="select" data-testid="progress-exercise" @change="selected = ($event.target as HTMLSelectElement).value as ExerciseId">
        <option v-for="id in exercises" :key="id" :value="id">{{ exerciseTitle(id) }}</option>
      </select>
    </label>
    <div v-if="metrics.length > 1" class="flex flex-wrap items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
      {{ t('therapist.charts.rangeMetric') }}
      <button
        v-for="m in metrics"
        :key="m"
        type="button"
        :aria-pressed="m === metric"
        class="rounded-lg border px-3 py-1.5"
        :class="m === metric ? 'border-brand-500 text-brand-600 dark:text-brand-400' : 'border-gray-300 dark:border-gray-700'"
        @click="metric = m"
      >
        {{ metricLabel(m) }}
      </button>
    </div>
    <p v-if="hasLow" class="text-sm text-gray-600 dark:text-gray-400">
      <span class="mr-1 inline-block h-2.5 w-2.5 bg-error-500" aria-hidden="true" /> {{ t('therapist.quality.legend') }}
    </p>
    <ExerciseCharts :rows="rows" :calibrations="inPeriod" :metrics="metric ? [metric] : []" />
  </div>
</template>
