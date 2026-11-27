<script setup lang="ts">
// Вибір аватара: завантаження власного зображення (перевірка формату й розміру, обрізання до 256 × 256)
// або один із пресетів. v-model — рядок аватара ("preset:<id>", data URL або "" — без аватара).
import { ref } from 'vue'
import UserAvatar from './UserAvatar.vue'
import { AVATAR_PRESETS, AVATAR_TYPES, resizeAvatar, validateAvatarFile } from '@/utils/avatar'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const model = defineModel<string>({ required: true })
defineProps<{ name: string | null; disabled?: boolean }>()

const input = ref<HTMLInputElement | null>(null)
const error = ref<string | null>(null)
const processing = ref(false)

async function onFile(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  ;(event.target as HTMLInputElement).value = '' // той самий файл можна обрати ще раз
  if (!file) return
  error.value = validateAvatarFile(file)
  if (error.value) return
  processing.value = true
  try {
    model.value = await resizeAvatar(file)
  } catch (e) {
    error.value = e instanceof Error ? e.message : t('profile.avatar.errors.process')
  } finally {
    processing.value = false
  }
}

function choosePreset(id: string) {
  error.value = null
  model.value = `preset:${id}`
}
</script>

<template>
  <fieldset :disabled="disabled" class="space-y-4">
    <legend class="mb-3 text-sm font-medium text-gray-700 dark:text-gray-400">{{ t('profile.avatar.title') }}</legend>
    <div class="flex flex-wrap items-center gap-4">
      <div class="relative">
        <UserAvatar :avatar="model || null" :name="name" :size="88" />
        <div
          v-if="processing"
          class="absolute inset-0 flex items-center justify-center rounded-full bg-white/70 dark:bg-gray-900/70"
          aria-live="polite"
        >
          <span class="h-6 w-6 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
          <span class="sr-only">{{ t('profile.avatar.processing') }}</span>
        </div>
      </div>
      <div class="flex flex-wrap gap-2">
        <button
          type="button"
          class="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-white/5"
          :disabled="processing"
          @click="input?.click()"
        >
          {{ t('profile.avatar.upload') }}
        </button>
        <button
          v-if="model"
          type="button"
          class="rounded-lg px-3 py-2 text-sm font-medium text-error-600 hover:bg-error-50 dark:text-error-500 dark:hover:bg-error-500/10"
          @click="model = ''"
        >
          {{ t('profile.avatar.remove') }}
        </button>
        <input ref="input" type="file" class="sr-only" :accept="AVATAR_TYPES.join(',')" tabindex="-1" @change="onFile" />
      </div>
    </div>
    <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('profile.avatar.hint') }}</p>
    <p v-if="error" class="text-sm text-error-600 dark:text-error-500" role="alert">{{ error }}</p>

    <div>
      <p class="mb-2 text-sm text-gray-500 dark:text-gray-400">{{ t('profile.avatar.orPreset') }}</p>
      <div class="flex flex-wrap gap-2" role="radiogroup" :aria-label="t('profile.avatar.presetsLabel')">
        <button
          v-for="p in AVATAR_PRESETS"
          :key="p.id"
          type="button"
          role="radio"
          :aria-checked="model === `preset:${p.id}`"
          :aria-label="p.label"
          :title="p.label"
          :style="{ backgroundColor: p.bg }"
          :class="model === `preset:${p.id}` ? 'ring-3 ring-brand-500 ring-offset-2 dark:ring-offset-gray-900' : 'hover:scale-105'"
          class="flex h-11 w-11 items-center justify-center rounded-full text-2xl transition-transform"
          @click="choosePreset(p.id)"
        >
          {{ p.emoji }}
        </button>
      </div>
    </div>
  </fieldset>
</template>
