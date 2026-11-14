<script setup lang="ts">
// Сірий пульсуючий блок-заглушка на час завантаження
withDefaults(defineProps<{ rounded?: string }>(), { rounded: 'rounded-lg' })
</script>

<template>
  <div :class="rounded" class="animate-pulse bg-gray-200 dark:bg-gray-800" aria-hidden="true" />
</template>
