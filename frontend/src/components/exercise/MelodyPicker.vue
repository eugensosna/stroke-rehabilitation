<script setup lang="ts">
// Melody choice for the "Piano" game: a melody hints which key to press next; "free play" — random keys.
import { useI18n } from 'vue-i18n'
import { MELODIES } from '@/games/melodies'
import { usePianoMelody } from '@/composables/usePianoMelody'
import type { useExerciseAudio } from '@/composables/useExerciseAudio'

const props = withDefaults(defineProps<{ audio: ReturnType<typeof useExerciseAudio>; compact?: boolean }>(), {
  compact: false,
})
const { t } = useI18n()
const { choice, preview } = usePianoMelody()
</script>

<template>
  <div
    class="flex flex-wrap items-center gap-2"
    :class="compact ? 'rounded-xl bg-white/90 px-3 py-2 text-base shadow' : 'justify-center text-xl'"
    data-testid="melody-picker"
  >
    <label :for="compact ? 'melody-compact' : 'melody'" class="font-semibold text-gray-900">
      {{ t('games.piano.melodyLabel') }}
    </label>
    <select
      :id="compact ? 'melody-compact' : 'melody'"
      v-model="choice"
      class="rounded-lg border-2 border-gray-400 bg-white px-3 py-1.5 text-gray-900"
    >
      <option v-for="m in MELODIES" :key="m.id" :value="m.id">{{ t(`games.piano.melodies.${m.id}`) }}</option>
      <option value="free">{{ t('games.piano.free') }}</option>
    </select>
    <button
      v-if="choice !== 'free'"
      type="button"
      class="rounded-lg border-2 border-gray-400 bg-white px-3 py-1.5 font-semibold text-gray-900 hover:bg-gray-50 disabled:opacity-50"
      :disabled="!props.audio.enabled.value"
      :title="props.audio.enabled.value ? undefined : t('exercise.soundOff')"
      @click="preview(props.audio)"
    >
      ▶ {{ t('games.piano.listen') }}
    </button>
  </div>
</template>
