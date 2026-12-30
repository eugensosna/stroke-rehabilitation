<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { containRect, coverRect, drawHandSkeleton } from '@/utils/drawHandSkeleton'
import type { HandFrame } from '@/types/landmarks'

// Webcam thumbnail: mirrored video (CSS) with the hand skeleton on top.
// The video is the frame source for the model — the model frame is not mirrored.
const props = withDefaults(
  defineProps<{
    frame: HandFrame | null
    /** Points to highlight on the skeleton */
    highlight?: number[]
    label?: string
    /** Show the whole camera frame instead of cropping it to the box */
    contain?: boolean
  }>(),
  { highlight: () => [], label: undefined, contain: false },
)

const video = ref<HTMLVideoElement | null>(null)
const overlay = ref<HTMLCanvasElement | null>(null)
let observer: ResizeObserver | null = null

function draw() {
  const canvas = overlay.value
  const ctx = canvas?.getContext('2d')
  if (!canvas || !ctx) return
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  const v = video.value
  const rect = (props.contain ? containRect : coverRect)(canvas.width, canvas.height, v?.videoWidth || 640, v?.videoHeight || 480)
  const style = {
    mirrored: true,
    rect,
    highlight: props.highlight,
    lineWidth: Math.max(2, rect.width / 120),
    radius: Math.max(3, rect.width / 110),
  }
  const hands = props.frame?.hands
  if (!props.frame || !hands) {
    drawHandSkeleton(ctx, props.frame, style)
    return
  }
  // games played with both hands: each one in the colour of its side
  drawHandSkeleton(ctx, { ...props.frame, landmarks: hands.left }, { ...style, lineColor: '#60a5fa', highlightColor: '#2563eb' })
  drawHandSkeleton(ctx, { ...props.frame, landmarks: hands.right }, { ...style, lineColor: '#fb923c', highlightColor: '#ea580c' })
}

function resize() {
  const canvas = overlay.value
  if (!canvas) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = Math.round(canvas.clientWidth * dpr)
  canvas.height = Math.round(canvas.clientHeight * dpr)
  draw()
}

watch(() => [props.frame, props.contain], draw)

onMounted(() => {
  observer = new ResizeObserver(resize)
  if (overlay.value) observer.observe(overlay.value)
  resize()
})
onUnmounted(() => observer?.disconnect())

defineExpose({ video })
</script>

<template>
  <figure class="cam-thumb">
    <video ref="video" class="cam-video" :class="{ contain }" autoplay playsinline muted :aria-label="label ?? $t('exercise.webcam')" />
    <canvas ref="overlay" class="cam-overlay" aria-hidden="true" />
    <figcaption class="sr-only">{{ label ?? $t('exercise.webcam') }}</figcaption>
  </figure>
</template>

<style scoped>
.cam-thumb {
  position: relative;
  width: 100%;
  aspect-ratio: 4 / 3;
  margin: 0;
  overflow: hidden;
  border-radius: 14px;
  background: #0f172a;
}
.cam-video,
.cam-overlay {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.cam-video {
  object-fit: cover;
  /* the image is mirrored only on screen; the model receives the frame unmirrored */
  transform: scaleX(-1);
}
.cam-video.contain {
  object-fit: contain;
}
</style>
