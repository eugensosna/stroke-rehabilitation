<script setup lang="ts">
// Prompt of the hands-free start / replay: "show your hand" or the seconds left, with a way to cancel
import BigButton from './BigButton.vue'

defineProps<{
  kind: 'start' | 'replay'
  /** Seconds left; null — waiting for a hand */
  remaining: number | null
  cancelled: boolean
  /** Replaying now would discard results that are not saved */
  unsaved?: boolean
}>()
defineEmits<{ cancel: [] }>()
</script>

<template>
  <div
    class="flex flex-wrap items-center justify-center gap-x-6 gap-y-3 rounded-2xl border-2 border-blue-700 bg-blue-50 px-6 py-3 text-blue-950"
    data-testid="auto-start"
  >
    <!-- the number is outside the live region: a screen reader announces the prompt, not every second -->
    <p class="text-2xl font-semibold" role="status">
      <template v-if="cancelled">{{ $t('exercise.auto.cancelled') }}</template>
      <template v-else-if="unsaved">{{ $t('exercise.auto.unsaved') }}</template>
      <template v-else-if="remaining === null">{{ $t(`exercise.auto.${kind}Hand`) }}</template>
      <template v-else>{{ $t(`exercise.auto.${kind}In`) }}</template>
    </p>
    <template v-if="!cancelled && !unsaved">
      <span
        v-if="remaining !== null"
        class="min-w-[2ch] text-center text-7xl leading-none font-bold tabular-nums"
        role="timer"
        data-testid="countdown"
        >{{ remaining }}</span
      >
      <BigButton variant="secondary" @click="$emit('cancel')">{{ $t('exercise.auto.cancel') }}</BigButton>
    </template>
  </div>
</template>
