<template>
  <div :class="['overflow-hidden rounded-lg', aspectRatioClass, className]">
    <!-- youtube-nocookie and only after consent to third-party content (the "marketing" category) -->
    <iframe
      v-if="allowed"
      :src="`https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}`"
      :title="title"
      frameborder="0"
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
      referrerpolicy="strict-origin-when-cross-origin"
      allowfullscreen
      class="w-full h-full"
    ></iframe>
    <div
      v-else
      class="flex h-full w-full flex-col items-center justify-center gap-3 bg-gray-100 p-4 text-center text-sm text-gray-600 dark:bg-white/5 dark:text-gray-400"
    >
      <p>{{ $t('privacy.youtube.notice') }}</p>
      <div class="flex flex-wrap justify-center gap-2">
        <button type="button" class="rounded-lg bg-brand-500 px-3 py-2 font-medium text-white hover:bg-brand-600" @click="loadOnce = true">
          {{ $t('privacy.youtube.show') }}
        </button>
        <button type="button" class="rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700" @click="openPreferences">
          {{ $t('legal.cookieSettings') }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useConsent } from '@/services/consent'

type AspectRatio = '16:9' | '4:3' | '21:9' | '1:1'

interface Props {
  videoId: string
  aspectRatio?: AspectRatio
  title?: string
  className?: string
}

const props = withDefaults(defineProps<Props>(), {
  aspectRatio: '16:9',
  title: 'YouTube video',
  className: '',
})

const { hasConsent, openPreferences } = useConsent()
/** One-time consent for this particular video (user click) */
const loadOnce = ref(false)
const allowed = computed(() => loadOnce.value || hasConsent('marketing'))

const aspectRatioClass = computed(() => {
  const aspectRatioClasses = {
    '16:9': 'aspect-video',
    '4:3': 'aspect-4/3',
    '21:9': 'aspect-21/9',
    '1:1': 'aspect-square',
  }
  return aspectRatioClasses[props.aspectRatio]
})
</script>
