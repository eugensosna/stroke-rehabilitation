<script setup lang="ts">
// Відвідуваність: кількість сесій за датами або сумарно за днями тижня
import { computed, ref } from 'vue'
import VueApexCharts from 'vue3-apexcharts'
import type { ApexOptions } from 'apexcharts'
import ChartCard from './ChartCard.vue'
import { CHART_COLORS, dateAxis, useChartBase, utcTs } from './chartTheme'
import { weekdayShort } from '@/utils/profileFormat'
import { useI18n } from 'vue-i18n'
import type { UserStats } from '@/types/profile'

const props = defineProps<{ stats: UserStats | null; loading: boolean }>()
const { t } = useI18n()

type View = 'dates' | 'weekdays'
const view = ref<View>('dates')
const base = useChartBase()

const empty = computed(() => !props.stats || props.stats.summary.sessions === 0)

const series = computed(() => {
  const s = props.stats
  if (!s) return []
  if (view.value === 'weekdays') return [{ name: t('profile.kpi.sessions'), data: s.weekday.map((w) => w.sessions) }]
  return [{ name: t('profile.kpi.sessions'), data: s.daily.map((d) => ({ x: utcTs(d.date), y: d.sessions })) }]
})

const options = computed<ApexOptions>(() => {
  const b = base.value
  const many = (props.stats?.daily.length ?? 0) > 45
  return {
    ...b,
    chart: { ...b.chart, type: 'bar' },
    colors: [CHART_COLORS.brand],
    plotOptions: { bar: { columnWidth: view.value === 'weekdays' ? '45%' : many ? '90%' : '60%', borderRadius: 4, borderRadiusApplication: 'end' } },
    xaxis: view.value === 'weekdays' ? { ...b.xaxis, type: 'category', categories: weekdayShort() } : dateAxis(b),
    yaxis: { ...b.yaxis, min: 0, forceNiceScale: true, labels: { ...(b.yaxis as ApexYAxis).labels, formatter: (v: number) => String(Math.round(v)) } },
    tooltip: {
      ...b.tooltip,
      x: { format: 'dd MMMM yyyy' },
      y: { formatter: (v: number) => t('units.sessions', v) },
    },
  }
})

const subtitle = computed(() => {
  const s = props.stats?.summary
  if (!s) return undefined
  return t('profile.attendance.subtitle', { sessions: t('units.sessions', s.sessions), days: t('units.days', s.activeDays) })
})
</script>

<template>
  <ChartCard
    :title="t('profile.attendance.title')"
    :subtitle="subtitle"
    :loading="loading && !stats"
    :empty="empty"
    :empty-title="t('profile.attendance.emptyTitle')"
  >
    <template #actions>
      <div class="inline-flex rounded-lg border border-gray-200 text-xs dark:border-gray-800" role="radiogroup" :aria-label="t('profile.attendance.grouping')">
        <button
          v-for="v in [{ id: 'dates', label: t('profile.attendance.byDates') }, { id: 'weekdays', label: t('profile.attendance.byWeekdays') }] as const"
          :key="v.id"
          type="button"
          role="radio"
          :aria-checked="view === v.id"
          :class="view === v.id ? 'bg-gray-100 text-gray-900 dark:bg-gray-800 dark:text-white' : 'text-gray-500 dark:text-gray-400'"
          class="px-3 py-1.5 first:rounded-l-lg last:rounded-r-lg"
          @click="view = v.id"
        >
          {{ v.label }}
        </button>
      </div>
    </template>
    <div :class="{ 'opacity-60 transition-opacity': loading }">
      <VueApexCharts type="bar" height="260" :options="options" :series="series" />
    </div>
  </ChartCard>
</template>
