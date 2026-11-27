<script setup lang="ts">
// Детальні налаштування згоди по категоріях; відкривається з банера, профілю, бічного меню
// і сторінки Політики cookies.
import { ref, watch } from 'vue'
import { useConsent, type OptionalCategory } from '@/services/consent'

const { record, preferencesOpen, closePreferences, saveConsent, withdrawConsent, trackers } = useConsent()

const CATEGORIES: { id: 'necessary' | OptionalCategory; title: string; text: string }[] = [
  {
    id: 'necessary',
    title: 'Необхідні',
    text: 'Вхід в акаунт (сховище сеансу), збереження вашого рішення щодо cookies, тема оформлення, налаштування звуку й ігор, результати вправ гостя в цьому браузері. Без них сервіс не працює, тому вимкнути їх не можна.',
  },
  {
    id: 'analytics',
    title: 'Аналітичні',
    text: 'Знеособлена статистика відвідувань, що допомагає покращувати сервіс.',
  },
  {
    id: 'marketing',
    title: 'Маркетингові та сторонній вміст',
    text: 'Вбудовані відео (YouTube) та інструменти сторонніх сервісів, які можуть встановлювати власні cookies.',
  },
]

const choice = ref<Record<OptionalCategory, boolean>>({ analytics: false, marketing: false })

watch(
  preferencesOpen,
  (open) => {
    if (open) {
      choice.value = {
        analytics: record.value?.categories.analytics ?? false,
        marketing: record.value?.categories.marketing ?? false,
      }
    }
  },
  { immediate: true },
)

const configured = (c: OptionalCategory) => trackers.some((t) => t.category === c)

function save() {
  saveConsent({ ...choice.value })
}
</script>

<template>
  <div
    v-if="preferencesOpen"
    class="fixed inset-0 z-[100000] flex items-end justify-center overflow-y-auto bg-gray-900/50 p-0 sm:items-center sm:p-4"
    @click.self="closePreferences"
    @keydown.esc="closePreferences"
  >
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cookie-prefs-title"
      class="w-full max-w-lg rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl sm:p-6 dark:bg-gray-900"
    >
      <h2 id="cookie-prefs-title" class="text-lg font-semibold text-gray-800 dark:text-white/90">
        Налаштування cookies
      </h2>
      <p class="mt-1 text-sm text-gray-500 dark:text-gray-400">
        Оберіть, які категорії дозволити. Деталі — у
        <router-link to="/cookie-policy" class="text-brand-500 underline" @click="closePreferences"
          >Політиці cookies</router-link
        >.
      </p>

      <ul class="mt-4 space-y-3">
        <li
          v-for="c in CATEGORIES"
          :key="c.id"
          class="rounded-xl border border-gray-200 p-4 dark:border-gray-800"
        >
          <label class="flex items-start justify-between gap-4" :for="`consent-${c.id}`">
            <span>
              <span class="block text-sm font-medium text-gray-800 dark:text-white/90">{{ c.title }}</span>
              <span class="mt-1 block text-sm text-gray-500 dark:text-gray-400">{{ c.text }}</span>
              <span
                v-if="c.id !== 'necessary' && c.id !== 'marketing' && !configured(c.id)"
                class="mt-1 block text-xs text-gray-400"
                >Зараз не використовуються.</span
              >
            </span>
            <input
              v-if="c.id === 'necessary'"
              :id="`consent-${c.id}`"
              type="checkbox"
              checked
              disabled
              class="mt-1 h-5 w-5 shrink-0 accent-brand-500"
            />
            <input
              v-else
              :id="`consent-${c.id}`"
              v-model="choice[c.id]"
              type="checkbox"
              class="mt-1 h-5 w-5 shrink-0 cursor-pointer accent-brand-500"
              :data-testid="`consent-${c.id}`"
            />
          </label>
        </li>
      </ul>

      <div class="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
        <button
          v-if="record"
          type="button"
          class="rounded-lg px-3 py-2 text-sm text-gray-500 underline hover:text-gray-700 dark:text-gray-400"
          @click="withdrawConsent"
        >
          Відкликати всі згоди
        </button>
        <span v-else />
        <div class="flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            class="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-white/5"
            @click="saveConsent({ analytics: false, marketing: false })"
          >
            Лише необхідні
          </button>
          <button
            type="button"
            class="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600"
            @click="save"
          >
            Зберегти вибір
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
