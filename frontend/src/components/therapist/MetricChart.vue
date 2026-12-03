<script setup lang="ts">
// Line chart of one metric over time (one point per series); null values are not drawn
import { computed } from 'vue'
import VueApexCharts from 'vue3-apexcharts'
import type { ApexOptions } from 'apexcharts'
import ChartCard from '@/components/user-profile/ChartCard.vue'
import { CHART_COLORS, dateAxis, useChartBase } from '@/components/user-profile/chartTheme'
import { useTheme } from '@/components/layout/ThemeProvider.vue'
import { num } from '@/utils/journal'

interface Line {
  name: string
  data: [number, number | null][]
  /** Slot of the palette (0…4), so that a finger keeps its colour; by default — the position in the list */
  slot?: number
  /** Reference line (the mean over the fingers): grey and dashed */
  reference?: boolean
}

const props = withDefaults(
  defineProps<{
    title: string
    subtitle?: string
    series: Line[]
    unit?: string
    digits?: number
    min?: number
    max?: number
    /** Filled band between two values (calibration range) */
    band?: [number, [number, number]][]
    bandName?: string
    /** Times of the series with low tracking quality: their points are red squares */
    lowQuality?: number[]
    /** Horizontal line: the lowest acceptable value */
    threshold?: number
    /** Printed report: no card, no animation */
    paper?: boolean
  }>(),
  {
    subtitle: undefined, unit: '', digits: 0, min: undefined, max: undefined, band: undefined, bandName: '',
    lowQuality: () => [], threshold: undefined,
  },
)

/** Categorical palette checked for colour vision deficiencies; red is kept for low quality */
const LIGHT = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac']
const DARK = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b']
const { isDarkMode } = useTheme()
const base = useChartBase()
const type = computed(() => (props.band ? 'rangeArea' : 'line'))
const data = computed(() =>
  props.band
    ? [{ name: props.bandName, data: props.band.map(([x, y]) => ({ x, y })) }]
    : props.series.map(({ name, data }) => ({ name, data })),
)
const format = (v: number | null) => (v === null ? '—' : num(v, props.digits) + (props.unit ? ` ${props.unit}` : ''))

const options = computed<ApexOptions>(() => {
  const b = base.value
  const axis = dateAxis(b)
  const palette = isDarkMode.value ? DARK : LIGHT
  const low = new Set(props.lowQuality)
  return {
    ...b,
    chart: { ...b.chart, type: type.value, ...(props.paper ? { animations: { enabled: false } } : {}) },
    colors: props.band ? palette : props.series.map((s, i) => (s.reference ? CHART_COLORS.muted : palette[s.slot ?? i]!)),
    stroke: { width: 2, curve: 'straight', dashArray: props.band ? 0 : props.series.map((s) => (s.reference ? 6 : 0)) },
    ...(props.band ? { fill: { type: 'solid', opacity: 0.25 } } : {}),
    markers: {
      size: 4,
      strokeWidth: 0,
      discrete: props.band
        ? []
        : props.series.flatMap((s, seriesIndex) =>
            s.data.flatMap(([x], dataPointIndex) =>
              low.has(x)
                ? [{ seriesIndex, dataPointIndex, fillColor: CHART_COLORS.error, strokeColor: CHART_COLORS.error, size: 6, shape: 'square' as const }]
                : [],
            ),
          ),
    },
    annotations:
      props.threshold === undefined
        ? {}
        : { yaxis: [{ y: props.threshold, borderColor: CHART_COLORS.error, strokeDashArray: 4 }] },
    legend: { ...b.legend, show: !props.band && props.series.length > 1 },
    // series times are shown in the local time of the specialist
    xaxis: { ...axis, labels: { ...axis?.labels, datetimeUTC: false } },
    yaxis: {
      ...b.yaxis,
      min: props.min,
      max: props.max,
      title: { text: props.unit || undefined },
      labels: { ...(b.yaxis as ApexYAxis).labels, formatter: (v: number) => num(v, props.digits) },
    },
    tooltip: { ...b.tooltip, x: { format: 'dd MMMM, HH:mm' }, ...(props.band ? {} : { y: { formatter: format } }) },
  }
})
</script>

<template>
  <figure v-if="paper" class="min-w-0 break-inside-avoid border border-gray-300 p-3">
    <figcaption class="text-sm font-semibold text-gray-900">{{ title }}<span v-if="bandName"> — {{ bandName }}</span></figcaption>
    <VueApexCharts :key="type" :type="type" height="190" :options="options" :series="data" />
  </figure>
  <ChartCard v-else :title="title" :subtitle="subtitle" :loading="false" :empty="false">
    <VueApexCharts :key="type" :type="type" height="220" :options="options" :series="data" />
  </ChartCard>
</template>
