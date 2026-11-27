<script setup lang="ts">
// Перемикач періоду графіків: 7 днів / 30 днів / Весь час
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { StatsPeriod } from '@/types/profile'

const { t } = useI18n()

const model = defineModel<StatsPeriod>({ required: true })
defineProps<{ disabled?: boolean }>()

const options = computed<{ value: StatsPeriod; label: string }[]>(() => [
  { value: '7d', label: t('profile.period.days', 7) },
  { value: '30d', label: t('profile.period.days', 30) },
  { value: 'all', label: t('profile.period.all') },
])
</script>

<template>
  <div class="inline-flex rounded-lg bg-gray-100 p-0.5 dark:bg-gray-900" role="radiogroup" :aria-label="t('profile.period.label')">
    <button
      v-for="o in options"
      :key="o.value"
      type="button"
      role="radio"
      :aria-checked="model === o.value"
      :disabled="disabled"
      :class="
        model === o.value
          ? 'bg-white text-gray-900 shadow-theme-xs dark:bg-gray-800 dark:text-white'
          : 'text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white'
      "
      class="rounded-md px-3 py-2 text-sm font-medium transition-colors disabled:cursor-wait"
      @click="model = o.value"
    >
      {{ o.label }}
    </button>
  </div>
</template>
