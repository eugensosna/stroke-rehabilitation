<script setup lang="ts">
// Успішність за вправами: успіхи й невдачі (стовпці) та відсоток успіху (лінія)
import { computed } from 'vue'
import VueApexCharts from 'vue3-apexcharts'
import type { ApexOptions } from 'apexcharts'
import ChartCard from './ChartCard.vue'
import { CHART_COLORS, useChartBase } from './chartTheme'
import { formatPercent, gameTitle } from '@/utils/profileFormat'
import type { UserStats } from '@/types/profile'

const props = defineProps<{ stats: UserStats | null; loading: boolean }>()
const base = useChartBase()

/** Лише вправи зі спробами: аркадні ігри не мають перемог і поразок */
const games = computed(() => (props.stats?.byGame ?? []).filter((g) => g.kind === 'exercise' && g.attempts > 0))
const empty = computed(() => games.value.length === 0)

const series = computed(() => [
  { name: 'Успішні спроби', type: 'column', data: games.value.map((g) => g.successes) },
  { name: 'Невдалі спроби', type: 'column', data: games.value.map((g) => g.attempts - g.successes) },
  { name: 'Успішність, %', type: 'line', data: games.value.map((g) => g.successRatePct ?? 0) },
])

const options = computed<ApexOptions>(() => {
  const b = base.value
  const axisLabels = (b.yaxis as ApexYAxis).labels
  return {
    ...b,
    chart: { ...b.chart, type: 'line', stacked: true },
    colors: [CHART_COLORS.success, CHART_COLORS.error, CHART_COLORS.brand],
    stroke: { width: [0, 0, 3], curve: 'smooth' },
    markers: { size: [0, 0, 5] },
    plotOptions: { bar: { columnWidth: '45%', borderRadius: 4, borderRadiusApplication: 'end', borderRadiusWhenStacked: 'last' } },
    xaxis: { ...b.xaxis, categories: games.value.map((g) => gameTitle(g)), labels: { ...b.xaxis?.labels, trim: true, hideOverlappingLabels: false } },
    yaxis: [
      { seriesName: 'Успішні спроби', title: { text: 'Спроби' }, min: 0, labels: { ...axisLabels, formatter: (v: number) => String(Math.round(v)) } },
      { seriesName: 'Успішні спроби', show: false },
      { seriesName: 'Успішність, %', opposite: true, min: 0, max: 100, tickAmount: 4, labels: { ...axisLabels, formatter: (v: number) => `${Math.round(v)}%` } },
    ],
    tooltip: {
      ...b.tooltip,
      shared: true,
      intersect: false,
      y: { formatter: (v: number, { seriesIndex }: { seriesIndex: number }) => (seriesIndex === 2 ? formatPercent(v) : String(v)) },
    },
  }
})

const subtitle = computed(() => {
  const s = props.stats?.summary
  if (!s || s.attempts === 0) return 'Спроби у вправах за обраний період'
  return `${formatPercent(s.successRatePct)} успішних спроб за період (${s.successes} з ${s.attempts})`
})
</script>

<template>
  <ChartCard
    title="Успішність у вправах"
    :subtitle="subtitle"
    :loading="loading && !stats"
    :empty="empty"
    empty-title="Ще немає спроб у вправах"
    empty-text="Тут з’явиться співвідношення успішних і невдалих спроб за кожною вправою."
  >
    <div :class="{ 'opacity-60 transition-opacity': loading }" class="overflow-x-auto">
      <div :style="{ minWidth: `${Math.max(320, games.length * 110)}px` }">
        <VueApexCharts type="line" height="300" :options="options" :series="series" />
      </div>
    </div>
  </ChartCard>
</template>
