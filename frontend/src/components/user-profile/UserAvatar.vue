<script setup lang="ts">
// Аватар: завантажене зображення, пресет (емодзі на кольоровому тлі) або ініціали
import { computed } from 'vue'
import { initials, parseAvatar } from '@/utils/avatar'

const props = withDefaults(defineProps<{ avatar: string | null; name: string | null; size?: number }>(), { size: 96 })

const parsed = computed(() => parseAvatar(props.avatar))
const box = computed(() => ({ width: `${props.size}px`, height: `${props.size}px` }))
</script>

<template>
  <div
    :style="box"
    class="relative shrink-0 overflow-hidden rounded-full border-4 border-white bg-gray-100 shadow-theme-md dark:border-gray-900 dark:bg-gray-800"
  >
    <img v-if="parsed.type === 'image'" :src="parsed.url" :alt="$t('profile.avatar.alt', { name: name ?? '' })" class="h-full w-full object-cover" />
    <div
      v-else-if="parsed.type === 'preset'"
      :style="{ backgroundColor: parsed.preset.bg, fontSize: `${size * 0.5}px` }"
      class="flex h-full w-full items-center justify-center leading-none"
      role="img"
      :aria-label="$t('profile.avatar.presetAlt', { label: parsed.preset.label })"
    >
      {{ parsed.preset.emoji }}
    </div>
    <div
      v-else
      :style="{ fontSize: `${size * 0.36}px` }"
      class="flex h-full w-full items-center justify-center bg-brand-100 font-semibold text-brand-600 dark:bg-brand-500/20 dark:text-brand-400"
      role="img"
      :aria-label="$t('profile.avatar.alt', { name: name ?? '' })"
    >
      {{ initials(name) }}
    </div>
  </div>
</template>
