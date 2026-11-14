<script setup lang="ts">
// Відвідуваність: кількість сесій за датами або сумарно за днями тижня
import { computed, ref } from 'vue'
import VueApexCharts from 'vue3-apexcharts'
import type { ApexOptions } from 'apexcharts'
import ChartCard from './ChartCard.vue'
import { CHART_COLORS, dateAxis, useChartBase, utcTs } from './chartTheme'
import { plural, WEEKDAY_SHORT } from '@/utils/profileFormat'
import type { UserStats } from '@/types/profile'

const props = defineProps<{ stats: UserStats | null; loading: boolean }>()

type View = 'dates' | 'weekdays'
const view = ref<View>('dates')
const base = useChartBase()

const empty = computed(() => !props.stats || props.stats.summary.sessions === 0)

const series = computed(() => {
  const s = props.stats
  if (!s) return []
  if (view.value === 'weekdays') return [{ name: 'Сесії', data: s.weekday.map((w) => w.sessions) }]
  return [{ name: 'Сесії', data: s.daily.map((d) => ({ x: utcTs(d.date), y: d.sessions })) }]
})

const options = computed<ApexOptions>(() => {
  const b = base.value
  const many = (props.stats?.daily.length ?? 0) > 45
  return {
    ...b,
    chart: { ...b.chart, type: 'bar' },
    colors: [CHART_COLORS.brand],
    plotOptions: { bar: { columnWidth: view.value === 'weekdays' ? '45%' : many ? '90%' : '60%', borderRadius: 4, borderRadiusApplication: 'end' } },
    xaxis: view.value === 'weekdays' ? { ...b.xaxis, type: 'category', categories: WEEKDAY_SHORT } : dateAxis(b),
    yaxis: { ...b.yaxis, min: 0, forceNiceScale: true, labels: { ...(b.yaxis as ApexYAxis).labels, formatter: (v: number) => String(Math.round(v)) } },
    tooltip: {
      ...b.tooltip,
      x: { format: 'dd MMMM yyyy' },
      y: { formatter: (v: number) => `${v} ${plural(v, 'сесія', 'сесії', 'сесій')}` },
    },
  }
})

const subtitle = computed(() => {
  const s = props.stats?.summary
  if (!s) return undefined
  return `${s.sessions} ${plural(s.sessions, 'сесія', 'сесії', 'сесій')} за ${s.activeDays} ${plural(s.activeDays, 'день', 'дні', 'днів')}`
})
</script>

<template>
  <ChartCard
    title="Відвідуваність"
    :subtitle="subtitle"
    :loading="loading && !stats"
    :empty="empty"
    empty-title="Ще немає занять за цей період"
  >
    <template #actions>
      <div class="inline-flex rounded-lg border border-gray-200 text-xs dark:border-gray-800" role="radiogroup" aria-label="Групування">
        <button
          v-for="v in [{ id: 'dates', label: 'За датами' }, { id: 'weekdays', label: 'За днями тижня' }] as const"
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
