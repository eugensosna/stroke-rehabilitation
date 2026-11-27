<script setup lang="ts">
// Success per exercise: successes and failures (columns) and success rate (line)
import { computed } from 'vue'
import VueApexCharts from 'vue3-apexcharts'
import type { ApexOptions } from 'apexcharts'
import ChartCard from './ChartCard.vue'
import { CHART_COLORS, useChartBase } from './chartTheme'
import { formatPercent, gameTitle } from '@/utils/profileFormat'
import type { UserStats } from '@/types/profile'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const props = defineProps<{ stats: UserStats | null; loading: boolean }>()
const base = useChartBase()

/** Only exercises with attempts: arcade games have no wins and losses */
const games = computed(() => (props.stats?.byGame ?? []).filter((g) => g.kind === 'exercise' && g.attempts > 0))
const empty = computed(() => games.value.length === 0)

const series = computed(() => [
  { name: t('profile.success.successful'), type: 'column', data: games.value.map((g) => g.successes) },
  { name: t('profile.success.failed'), type: 'column', data: games.value.map((g) => g.attempts - g.successes) },
  { name: t('profile.success.ratePct'), type: 'line', data: games.value.map((g) => g.successRatePct ?? 0) },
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
      { seriesName: t('profile.success.successful'), title: { text: t('profile.success.attempts') }, min: 0, labels: { ...axisLabels, formatter: (v: number) => String(Math.round(v)) } },
      { seriesName: t('profile.success.successful'), show: false },
      { seriesName: t('profile.success.ratePct'), opposite: true, min: 0, max: 100, tickAmount: 4, labels: { ...axisLabels, formatter: (v: number) => `${Math.round(v)}%` } },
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
  if (!s || s.attempts === 0) return t('profile.success.subtitleEmpty')
  return t('profile.success.subtitle', { pct: formatPercent(s.successRatePct), successes: s.successes, attempts: s.attempts })
})
</script>

<template>
  <ChartCard
    :title="t('profile.success.title')"
    :subtitle="subtitle"
    :loading="loading && !stats"
    :empty="empty"
    :empty-title="t('profile.success.emptyTitle')"
    :empty-text="t('profile.success.emptyText')"
  >
    <div :class="{ 'opacity-60 transition-opacity': loading }" class="overflow-x-auto">
      <div :style="{ minWidth: `${Math.max(320, games.length * 110)}px` }">
        <VueApexCharts type="line" height="300" :options="options" :series="series" />
      </div>
    </div>
  </ChartCard>
</template>
