<script setup lang="ts">
// Small screens: how much of the camera image shows through the content in front of it
import { CAMERA_VISIBILITY } from '@/composables/useCompactGameView'

const visibility = defineModel<number>({ required: true })
</script>

<template>
  <label class="camera-visibility">
    <span>{{ $t('exercise.cameraVisibility') }}</span>
    <input
      v-model.number="visibility"
      type="range"
      :min="CAMERA_VISIBILITY.min"
      :max="CAMERA_VISIBILITY.max"
      :step="CAMERA_VISIBILITY.step"
      data-testid="camera-visibility"
    />
    <span class="tabular-nums">{{ Math.round(visibility * 100) }} %</span>
  </label>
</template>

<style scoped>
.camera-visibility {
  display: flex;
  flex: 1 1 280px;
  align-items: center;
  gap: 12px;
  max-width: 520px;
  min-height: 48px;
  font-size: 1.125rem;
  white-space: nowrap;
  color: #111827;
}
.dark .camera-visibility {
  color: #fff;
}
.camera-visibility input {
  flex: 1;
  min-width: 100px;
  height: 48px; /* large touch target */
  accent-color: #1d4ed8;
}
</style>
