<script setup lang="ts">
// Порожній стан: даних ще немає (новачок) або сталася помилка завантаження
defineProps<{ title: string; text?: string; icon?: string; actionText?: string; actionTo?: string }>()
defineEmits<{ action: [] }>()
</script>

<template>
  <div class="flex flex-col items-center justify-center gap-2 px-4 py-10 text-center">
    <span class="text-4xl" aria-hidden="true">{{ icon ?? '📊' }}</span>
    <p class="font-medium text-gray-800 dark:text-white/90">{{ title }}</p>
    <p v-if="text" class="max-w-sm text-sm text-gray-500 dark:text-gray-400">{{ text }}</p>
    <router-link
      v-if="actionText && actionTo"
      :to="actionTo"
      class="mt-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600"
      >{{ actionText }}</router-link
    >
    <button
      v-else-if="actionText"
      type="button"
      class="mt-2 rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-white/5"
      @click="$emit('action')"
    >
      {{ actionText }}
    </button>
  </div>
</template>
