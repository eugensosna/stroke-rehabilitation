<script setup lang="ts">
// Обгортка графіка: заголовок, skeleton під час завантаження, порожній стан
import SkeletonBlock from './SkeletonBlock.vue'
import EmptyState from './EmptyState.vue'

defineProps<{
  title: string
  subtitle?: string
  loading: boolean
  empty: boolean
  emptyTitle?: string
  emptyText?: string
}>()
</script>

<template>
  <section class="min-w-0 rounded-2xl border border-gray-200 bg-white p-4 sm:p-6 dark:border-gray-800 dark:bg-white/[0.03]">
    <header class="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h3 class="text-base font-semibold text-gray-800 dark:text-white/90">{{ title }}</h3>
        <p v-if="subtitle" class="mt-0.5 text-sm text-gray-500 dark:text-gray-400">{{ subtitle }}</p>
      </div>
      <slot name="actions" />
    </header>
    <div v-if="loading" class="space-y-3" aria-busy="true">
      <SkeletonBlock class="h-56 w-full" />
    </div>
    <EmptyState
      v-else-if="empty"
      :title="emptyTitle ?? $t('profile.chart.noData')"
      :text="emptyText ?? $t('profile.chart.noDataText')"
      :action-text="$t('profile.toExercises')"
      action-to="/exercises"
    />
    <slot v-else />
  </section>
</template>
