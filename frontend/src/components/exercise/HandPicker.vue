<script setup lang="ts">
// "Which hand do you play with?": automatically / right / left, and the hand the game is going to use
import { computed } from 'vue'
import BigButton from './BigButton.vue'
import { HAND_CHOICES, type PlayingHandApi } from '@/composables/usePlayingHand'

const props = defineProps<{ playing: PlayingHandApi }>()

const status = computed(() => {
  const { hand, bothVisible, otherOnly } = props.playing
  if (bothVisible.value) return 'exercise.hand.both'
  if (hand.value === null) return 'exercise.hand.show'
  if (otherOnly.value) return hand.value === 'right' ? 'hints.showRight' : 'hints.showLeft'
  return `exercise.hand.${hand.value}Playing`
})
</script>

<template>
  <div class="flex flex-col items-center gap-3" data-testid="hand-picker">
    <p id="hand-picker-label" class="text-2xl font-semibold text-gray-900 dark:text-white">{{ $t('exercise.hand.question') }}</p>
    <div class="flex flex-wrap justify-center gap-3" role="group" aria-labelledby="hand-picker-label">
      <BigButton
        v-for="c in HAND_CHOICES"
        :key="c"
        :variant="playing.choice.value === c ? 'primary' : 'secondary'"
        :aria-pressed="playing.choice.value === c"
        :data-testid="`hand-${c}`"
        @click="playing.setChoice(c)"
      >
        {{ $t(`exercise.hand.${c}`) }}
      </BigButton>
    </div>
    <p class="text-2xl text-gray-800 dark:text-gray-200" role="status" data-testid="hand-status">{{ $t(status) }}</p>
  </div>
</template>
