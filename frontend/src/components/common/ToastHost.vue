<script setup lang="ts">
// Toast container: top right on desktop, full width at the bottom on phones.
import { useToast } from '@/composables/useToast'

const { toasts, dismiss } = useToast()

const styles = {
  success: 'border-success-500 bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-400',
  error: 'border-error-500 bg-error-50 text-error-700 dark:bg-error-500/15 dark:text-error-400',
  info: 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-400',
} as const

const icons = { success: '✓', error: '!', info: 'i' } as const
</script>

<template>
  <div
    class="pointer-events-none print:hidden fixed inset-x-4 bottom-4 z-99999 flex flex-col gap-2 sm:inset-x-auto sm:bottom-auto sm:right-6 sm:top-24 sm:w-96"
    aria-live="polite"
    role="status"
  >
    <TransitionGroup
      enter-from-class="translate-y-2 opacity-0"
      enter-active-class="transition duration-200"
      leave-to-class="opacity-0"
      leave-active-class="transition duration-150"
    >
      <div
        v-for="t in toasts"
        :key="t.id"
        :class="styles[t.kind]"
        class="pointer-events-auto flex items-start gap-3 rounded-xl border px-4 py-3 text-sm shadow-theme-lg"
      >
        <span
          class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current text-xs font-bold"
          aria-hidden="true"
          >{{ icons[t.kind] }}</span
        >
        <p class="flex-1">{{ t.message }}</p>
        <button
          type="button"
          class="-m-1 rounded p-1 opacity-70 hover:opacity-100"
          :aria-label="$t('common.closeNotification')"
          @click="dismiss(t.id)"
        >
          ✕
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>
