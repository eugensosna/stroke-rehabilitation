<script setup lang="ts">
// Tracking quality next to the results: worse results may come from worse conditions, not from the hand
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import MetricChart from './MetricChart.vue'
import EmptyState from '@/components/user-profile/EmptyState.vue'
import { lowQuality, MIN_DETECTION_PCT, MIN_FPS } from '@/utils/journal'
import type { SeriesRecord } from '@/types/exercise'

const props = defineProps<{ series: SeriesRecord[] }>()
const { t } = useI18n()

const rows = computed(() => [...props.series].reverse())
const line = (name: string, value: (s: SeriesRecord) => number | null) => ({
  name,
  data: rows.value.map((s): [number, number | null] => [Date.parse(s.startedAt), value(s)]),
})
const low = computed(() => rows.value.filter(lowQuality).map((s) => Date.parse(s.startedAt)))
</script>

<template>
  <EmptyState v-if="series.length === 0" :title="t('therapist.noSeries')" :text="t('therapist.noSeriesText')" />
  <div v-else class="space-y-4">
    <p class="text-sm text-gray-600 dark:text-gray-400">{{ t('therapist.charts.trackingText') }}</p>
    <p class="text-sm text-gray-600 dark:text-gray-400">
      <span class="mr-1 inline-block h-2.5 w-2.5 bg-error-500" aria-hidden="true" />
      {{ t('therapist.quality.legend') }}: {{ t('therapist.quality.rule', { pct: MIN_DETECTION_PCT, n: MIN_FPS }) }}. {{ t('therapist.quality.count', { n: low.length, total: series.length }) }}
    </p>
    <MetricChart :low-quality="low" :threshold="MIN_DETECTION_PCT" :title="t('therapist.charts.detection')" unit="%" :min="0" :max="100" :series="[line(t('therapist.charts.detection'), (s) => s.detectionRatePct)]" />
    <MetricChart :low-quality="low" :threshold="MIN_FPS" :title="t('therapist.charts.fps')" :unit="t('therapist.units.fps')" :min="0" :series="[line(t('therapist.charts.fps'), (s) => s.meanFps)]" />
    <MetricChart :low-quality="low" :title="t('therapist.charts.successAll')" unit="%" :min="0" :max="100" :series="[line(t('therapist.charts.success'), (s) => s.successRatePct)]" />
  </div>
</template>
