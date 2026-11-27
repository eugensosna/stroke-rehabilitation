<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { LOCALE_NAMES, SUPPORTED_LOCALES, setLocale, type AppLocale } from '@/i18n'

const { locale, t } = useI18n()

const current = computed({
  get: () => locale.value as AppLocale,
  set: (v: AppLocale) => setLocale(v),
})
</script>

<template>
  <label class="relative flex items-center">
    <span class="sr-only">{{ t('common.language') }}</span>
    <select
      v-model="current"
      :title="t('common.language')"
      class="h-11 appearance-none rounded-full border border-gray-200 bg-white pl-4 pr-8 text-sm font-medium text-gray-700 hover:bg-gray-100 focus:outline-hidden dark:border-gray-800 dark:bg-gray-900 dark:text-gray-400 dark:hover:bg-gray-800"
    >
      <option v-for="l in SUPPORTED_LOCALES" :key="l" :value="l">{{ l.toUpperCase() }} · {{ LOCALE_NAMES[l] }}</option>
    </select>
    <svg class="pointer-events-none absolute right-3 h-4 w-4 text-gray-500" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.17l3.71-3.94a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z" clip-rule="evenodd" />
    </svg>
  </label>
</template>
