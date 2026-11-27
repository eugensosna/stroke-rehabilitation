<script setup lang="ts">
// Банер згоди на cookies: з'являється, доки користувач не ухвалив рішення.
// «Прийняти» і «Відхилити» однаково помітні (без «темних патернів»), необов'язкові категорії вимкнені.
import { useConsent } from '@/services/consent'
import CookiePreferencesModal from './CookiePreferencesModal.vue'

const { needsDecision, preferencesOpen, openPreferences, acceptAll, rejectOptional } = useConsent()
</script>

<template>
  <div
    v-if="needsDecision && !preferencesOpen"
    role="region"
    aria-label="Згода на використання cookies"
    class="fixed inset-x-0 bottom-0 z-[99998] border-t border-gray-200 bg-white p-4 shadow-lg sm:inset-x-auto sm:bottom-4 sm:left-4 sm:max-w-md sm:rounded-2xl sm:border dark:border-gray-800 dark:bg-gray-900"
    data-testid="cookie-banner"
  >
    <h2 class="text-base font-semibold text-gray-800 dark:text-white/90">Ми поважаємо вашу приватність</h2>
    <p class="mt-2 text-sm text-gray-600 dark:text-gray-400">
      Ми використовуємо лише необхідні технології для входу та роботи вправ. Аналітичні й маркетингові
      інструменти вмикаються тільки з вашої згоди. Рішення можна змінити будь-коли в розділі
      «Налаштування cookies».
      <router-link to="/cookie-policy" class="text-brand-500 underline underline-offset-2">Політика cookies</router-link>
      ·
      <router-link to="/privacy-policy" class="text-brand-500 underline underline-offset-2"
        >Політика конфіденційності</router-link
      >
    </p>
    <div class="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
      <button
        type="button"
        class="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-white/5"
        @click="rejectOptional"
      >
        Відхилити
      </button>
      <button
        type="button"
        class="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-white/5"
        @click="openPreferences"
      >
        Налаштувати
      </button>
      <button
        type="button"
        class="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-white/5"
        @click="acceptAll"
      >
        Прийняти всі
      </button>
    </div>
  </div>
  <CookiePreferencesModal />
</template>
