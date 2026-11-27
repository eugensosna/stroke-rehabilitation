<script setup lang="ts">
// Динаміка часу занять по днях (area chart)
import { computed } from 'vue'
import VueApexCharts from 'vue3-apexcharts'
import type { ApexOptions } from 'apexcharts'
import ChartCard from './ChartCard.vue'
import { CHART_COLORS, dateAxis, useChartBase, utcTs } from './chartTheme'
import { formatMinutesShort, formatPlayTime } from '@/utils/profileFormat'
import type { UserStats } from '@/types/profile'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const props = defineProps<{ stats: UserStats | null; loading: boolean }>()
const base = useChartBase()

const empty = computed(() => !props.stats || props.stats.summary.playTimeMin === 0)

const series = computed(() => [
  { name: t('profile.playTime.series'), data: (props.stats?.daily ?? []).map((d) => ({ x: utcTs(d.date), y: d.playTimeMin })) },
])

const options = computed<ApexOptions>(() => {
  const b = base.value
  return {
    ...b,
    chart: { ...b.chart, type: 'area' },
    colors: [CHART_COLORS.success],
    stroke: { curve: 'smooth', width: 2 },
    fill: { type: 'gradient', gradient: { opacityFrom: 0.45, opacityTo: 0.05 } },
    markers: { size: (props.stats?.daily.length ?? 0) <= 31 ? 3 : 0, strokeWidth: 0, hover: { size: 5 } },
    xaxis: dateAxis(b),
    yaxis: { ...b.yaxis, min: 0, labels: { ...(b.yaxis as ApexYAxis).labels, formatter: (v: number) => formatMinutesShort(v) } },
    tooltip: { ...b.tooltip, x: { format: 'dd MMMM yyyy' }, y: { formatter: (v: number) => formatPlayTime(v) } },
  }
})

const subtitle = computed(() => {
  const s = props.stats?.summary
  if (!s) return undefined
  const avg = s.activeDays > 0 ? s.playTimeMin / s.activeDays : 0
  return t('profile.playTime.subtitle', { total: formatPlayTime(s.playTimeMin), avg: formatPlayTime(avg) })
})
</script>

<template>
  <ChartCard
    :title="t('profile.playTime.title')"
    :subtitle="subtitle"
    :loading="loading && !stats"
    :empty="empty"
    :empty-title="t('profile.playTime.emptyTitle')"
  >
    <div :class="{ 'opacity-60 transition-opacity': loading }">
      <VueApexCharts type="area" height="260" :options="options" :series="series" />
    </div>
  </ChartCard>
</template>
