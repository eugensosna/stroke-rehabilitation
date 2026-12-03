<script setup lang="ts">
// Charts of the metrics of table 2.2 for one exercise: one point per series. Used on the page and in the report
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import MetricChart from './MetricChart.vue'
import { FINGERS } from '@/model/config'
import { flexionByFinger, isolationByFinger, lowQuality, metricLabel, rangeHistory, unitOf } from '@/utils/journal'
import type { CalibrationRecord, ControlMetric, SeriesRecord } from '@/types/exercise'

const props = defineProps<{
  /** Series of the exercise, from oldest to newest */
  rows: SeriesRecord[]
  /** Calibrations of the period */
  calibrations: CalibrationRecord[]
  /** Metrics whose calibration range is shown */
  metrics: ControlMetric[]
  paper?: boolean
}>()
const { t } = useI18n()

const line = (name: string, value: (s: SeriesRecord) => number | null | undefined) => ({
  name,
  data: props.rows.map((s): [number, number | null] => [Date.parse(s.startedAt), value(s) ?? null]),
})
const low = computed(() => props.rows.filter(lowQuality).map((s) => Date.parse(s.startedAt)))
const common = computed(() => ({ lowQuality: low.value, paper: props.paper }))

const amplitude = computed(() => {
  const unit = props.rows[0]?.amplitudeUnit ?? 's'
  const k = unit === 'depth' || unit === 'frame' ? 100 : 1
  return {
    unit: unit === 'deg' ? '°' : k === 100 ? '%' : t('therapist.units.s'),
    digits: unit === 's' ? 2 : 0,
    series: [
      line(t('therapist.charts.mean'), (s) => (s.meanAmplitude === null ? null : s.meanAmplitude * k)),
      line(t('therapist.charts.max'), (s) => (s.maxAmplitude === null ? null : s.maxAmplitude * k)),
    ],
  }
})

const isolation = computed(() => {
  if (props.rows[0]?.exerciseId !== 'isolatedFinger') return []
  const byFinger = new Map(props.rows.map((s) => [s.id, isolationByFinger(s)]))
  const used = FINGERS.filter((k) => [...byFinger.values()].some((v) => v[k] !== undefined))
  return used.map((k) => ({
    ...line(t(`fingers.${k}`), (s) => {
      const v = byFinger.get(s.id)![k]
      return v === undefined ? null : v * 100
    }),
    slot: k - 1,
  }))
})

/** Φ_k of each finger against the mean Φ̄ (opening and closing): shows the fingers that lag behind */
const flexion = computed(() => {
  if (props.rows[0]?.exerciseId !== 'openClose') return []
  const bySeries = new Map(props.rows.map((s) => [s.id, flexionByFinger(s)]))
  if (![...bySeries.values()].some((v) => v)) return []
  return [
    ...FINGERS.map((k) => ({ ...line(t(`fingers.${k}`), (s) => bySeries.get(s.id)?.fingers[k]), slot: k - 1 })),
    { ...line(t('therapist.charts.flexionMean'), (s) => bySeries.get(s.id)?.mean), reference: true },
  ]
})

const bands = computed(() =>
  props.metrics.flatMap((metric) => {
    const band = rangeHistory(props.calibrations, metric).map((r): [number, [number, number]] => [
      r.t,
      [Math.min(r.xr, r.xg), Math.max(r.xr, r.xg)],
    ])
    return band.length ? [{ metric, band, deg: unitOf(metric) === 'deg' }] : []
  }),
)
</script>

<template>
  <div class="grid gap-4" :class="paper ? 'grid-cols-2' : 'lg:grid-cols-2'">
    <MetricChart v-bind="common" :title="t('therapist.charts.success')" unit="%" :min="0" :max="100" :series="[line(t('therapist.charts.success'), (s) => s.successRatePct)]" />
    <MetricChart
      v-bind="common"
      :title="t('therapist.charts.level')"
      :min="0"
      :series="[line(t('therapist.journal.startLevel'), (s) => s.startLevel), line(t('therapist.journal.endLevel'), (s) => s.endLevel)]"
    />
    <MetricChart v-bind="common" :title="t('therapist.charts.amplitude')" :unit="amplitude.unit" :digits="amplitude.digits" :series="amplitude.series" />
    <MetricChart
      v-for="b in bands"
      :key="b.metric"
      :paper="paper"
      :title="t('therapist.charts.range')"
      :subtitle="t('therapist.charts.rangeText')"
      :unit="b.deg ? '°' : t('therapist.units.s')"
      :digits="b.deg ? 0 : 2"
      :series="[]"
      :band="b.band"
      :band-name="metricLabel(b.metric)"
    />
    <MetricChart
      v-if="flexion.length"
      v-bind="common"
      :title="t('therapist.charts.flexion')"
      :subtitle="t('therapist.charts.flexionText')"
      unit="°"
      :series="flexion"
    />
    <MetricChart v-if="isolation.length" v-bind="common" :title="t('therapist.charts.isolation')" unit="%" :min="0" :max="100" :series="isolation" />
    <MetricChart v-bind="common" :title="t('therapist.charts.frequency')" :unit="t('therapist.units.hz')" :digits="2" :min="0" :series="[line(t('therapist.charts.frequency'), (s) => s.frequencyHz)]" />
    <MetricChart v-bind="common" :title="t('therapist.charts.rhythm')" :subtitle="t('therapist.charts.rhythmText')" unit="%" :min="0" :series="[line(t('therapist.charts.rhythm'), (s) => s.rhythmCvPct)]" />
    <MetricChart v-bind="common" :title="t('therapist.charts.hold')" :unit="t('therapist.units.sec')" :digits="1" :min="0" :series="[line(t('therapist.charts.hold'), (s) => s.meanHoldTimeS)]" />
  </div>
</template>
