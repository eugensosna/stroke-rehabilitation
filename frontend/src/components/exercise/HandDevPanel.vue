<script setup lang="ts">
import { computed } from 'vue'
import type { HandLandmarksSource } from '@/composables/useHandLandmarks'
import { useHandRecorder } from '@/composables/useHandRecorder'
import { t } from '@/i18n'

// Dev panel of the landmark source: processing rate, share of frames with a hand, mode, recording
const props = defineProps<{ source: HandLandmarksSource }>()

const recorder = useHandRecorder(props.source)
const visible = import.meta.env.DEV
const fpsText = computed(() => props.source.fps.value.toFixed(1))
const rateText = computed(() => `${Math.round(props.source.detectionRate.value * 100)} %`)
const modeText = computed(() => (props.source.mode.value === 'local' ? t('dev.modeLocal') : t('dev.modeRemote')))
const fpsLow = computed(() => props.source.fps.value > 0 && props.source.fps.value < props.source.config.minFps)
</script>

<template>
  <div v-if="visible" class="dev-panel" data-testid="hand-dev-panel">
    <span>{{ $t('dev.mode') }}: <b>{{ modeText }}</b></span>
    <span :class="{ low: fpsLow }">{{ $t('dev.rate') }}: <b>{{ fpsText }}</b> {{ $t('dev.fps') }}</span>
    <span>{{ $t('dev.handFrames') }}: <b>{{ rateText }}</b></span>
    <span>{{ $t('dev.hand') }}: <b>{{ source.lastFrame.value?.handedness === 'Right' ? $t('dev.right') : source.lastFrame.value?.handedness === 'Left' ? $t('dev.left') : '—' }}</b></span>
    <template v-if="recorder.enabled">
      <span>{{ $t('dev.recorded') }}: <b>{{ recorder.count.value }}</b></span>
      <button type="button" @click="recorder.download">{{ $t('dev.saveRecording') }}</button>
      <button type="button" @click="recorder.clear">{{ $t('dev.clear') }}</button>
    </template>
  </div>
</template>

<style scoped>
.dev-panel {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1rem;
  align-items: center;
  padding: 0.4rem 0.75rem;
  border: 1px dashed #94a3b8;
  border-radius: 8px;
  font: 13px/1.4 ui-monospace, monospace;
  color: #334155;
  background: #f8fafc;
}
.dev-panel .low b {
  color: #b91c1c;
}
.dev-panel button {
  padding: 0.15rem 0.6rem;
  border: 1px solid #64748b;
  border-radius: 6px;
  background: #fff;
}
:global(.dark) .dev-panel {
  color: #e2e8f0;
  background: #0f172a;
}
</style>
