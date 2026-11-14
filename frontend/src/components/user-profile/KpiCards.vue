<script setup lang="ts">
// Ключові показники за весь час: час у вправах, сесії, серія днів поспіль, успішність
import { computed } from 'vue'
import SkeletonBlock from './SkeletonBlock.vue'
import { formatPercent, formatPlayTime, plural } from '@/utils/profileFormat'
import type { StatsTotals } from '@/types/profile'

const props = defineProps<{ totals: StatsTotals | null; loading: boolean }>()

interface Kpi {
  label: string
  value: string
  hint: string
  icon: string
  tone: string
}

const cards = computed<Kpi[]>(() => {
  const t = props.totals
  if (!t) return []
  return [
    {
      label: 'Загальний час занять',
      value: formatPlayTime(t.playTimeMin),
      hint: t.activeDays > 0 ? `за ${t.activeDays} ${plural(t.activeDays, 'день', 'дні', 'днів')} занять` : 'ще не займалися',
      icon: '⏱',
      tone: 'bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400',
    },
    {
      label: 'Сесії',
      value: String(t.sessions),
      hint: `${plural(t.sessions, 'сесія', 'сесії', 'сесій')} вправ та ігор`,
      icon: '🎮',
      tone: 'bg-blue-light-50 text-blue-light-600 dark:bg-blue-light-500/15 dark:text-blue-light-400',
    },
    {
      label: 'Серія днів поспіль',
      value: `${t.currentStreakDays} ${plural(t.currentStreakDays, 'день', 'дні', 'днів')}`,
      hint: `найдовша — ${t.longestStreakDays} ${plural(t.longestStreakDays, 'день', 'дні', 'днів')}`,
      icon: '🔥',
      tone: 'bg-warning-50 text-warning-600 dark:bg-warning-500/15 dark:text-orange-400',
    },
    {
      label: 'Успішність',
      value: formatPercent(t.successRatePct),
      hint: t.attempts > 0 ? `${t.successes} з ${t.attempts} ${plural(t.attempts, 'спроби', 'спроб', 'спроб')}` : 'спроб ще не було',
      icon: '🎯',
      tone: 'bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-500',
    },
  ]
})
</script>

<template>
  <div class="grid grid-cols-1 gap-3 min-[340px]:grid-cols-2 sm:gap-4 xl:grid-cols-4">
    <template v-if="loading && !totals">
      <div
        v-for="i in 4"
        :key="i"
        class="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]"
        aria-busy="true"
      >
        <SkeletonBlock class="mb-4 h-10 w-10" rounded="rounded-xl" />
        <SkeletonBlock class="mb-2 h-4 w-28" />
        <SkeletonBlock class="h-7 w-24" />
      </div>
    </template>
    <div
      v-for="c in cards"
      v-else
      :key="c.label"
      class="min-w-0 rounded-2xl border border-gray-200 bg-white p-4 sm:p-5 dark:border-gray-800 dark:bg-white/[0.03]"
    >
      <div :class="c.tone" class="mb-4 flex h-10 w-10 items-center justify-center rounded-xl text-lg" aria-hidden="true">
        {{ c.icon }}
      </div>
      <p class="text-sm text-gray-500 dark:text-gray-400">{{ c.label }}</p>
      <p class="mt-1 text-xl font-bold text-gray-800 sm:text-2xl dark:text-white/90">{{ c.value }}</p>
      <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">{{ c.hint }}</p>
    </div>
  </div>
</template>
