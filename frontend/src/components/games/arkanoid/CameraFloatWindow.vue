<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { playStream } from '@/composables/useWebcamStream'

interface Props {
  stream: MediaStream | null
}

interface Emits {
  (e: 'close'): void
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

// Layout constants (px)
const MARGIN = 16
const MIN_WIDTH = 140
const HEADER_HEIGHT = 36
const FALLBACK_ASPECT = 16 / 9
const INITIAL_FRACTION = 0.2 // 1/5 of the viewport width and height

const videoRef = ref<HTMLVideoElement | null>(null)
const minimized = ref(false)
const dragging = ref(false)
const resizing = ref(false)

/** Natural aspect ratio of the camera image (width / height) */
const aspect = ref(FALLBACK_ASPECT)

/** Current size of the video area (keeps the aspect ratio) */
const size = ref({ w: 0, h: 0 })
/** Current position of the window (top-left corner, viewport coordinates) */
const pos = ref({ x: 0, y: 0 })

/** Viewport bounds for the window */
function viewport() {
  return { w: window.innerWidth, h: window.innerHeight }
}

/** Largest width that fits the viewport while keeping the aspect ratio */
function maxWidth() {
  const vp = viewport()
  return Math.max(MIN_WIDTH, Math.min(vp.w - 2 * MARGIN, (vp.h - 2 * MARGIN - HEADER_HEIGHT) * aspect.value))
}

function clampWidth(w: number) {
  return Math.max(MIN_WIDTH, Math.min(maxWidth(), w))
}

/** Keep the window inside the viewport */
function clampPos(x: number, y: number) {
  const vp = viewport()
  const totalH = size.value.h + HEADER_HEIGHT
  return {
    x: Math.max(0, Math.min(x, Math.max(0, vp.w - size.value.w))),
    y: Math.max(0, Math.min(y, Math.max(0, vp.h - totalH))),
  }
}

/** Read the camera aspect ratio from the video or the active track */
function readAspect(): number | null {
  const v = videoRef.value
  if (v && v.videoWidth > 0 && v.videoHeight > 0) return v.videoWidth / v.videoHeight
  const settings = props.stream?.getVideoTracks()[0]?.getSettings()
  if (settings?.width && settings?.height) return settings.width / settings.height
  return null
}

/** Update the aspect ratio; refit height to the current width */
function syncAspect() {
  const next = readAspect()
  if (!next || Math.abs(next - aspect.value) < 0.001) return
  aspect.value = next
  if (size.value.w > 0) {
    const w = clampWidth(size.value.w)
    size.value = { w, h: w / next }
  }
  pos.value = clampPos(pos.value.x, pos.value.y)
}

/** Initial placement: top-right corner, fitted into a 20vw × 20vh box at the camera aspect ratio */
function initLayout() {
  const vp = viewport()
  aspect.value = readAspect() ?? FALLBACK_ASPECT
  const boxW = vp.w * INITIAL_FRACTION
  const boxH = vp.h * INITIAL_FRACTION
  // fit the aspect-ratio rectangle inside the box (no stretching, no clipping)
  let w = boxW
  let h = w / aspect.value
  if (h > boxH) {
    h = boxH
    w = h * aspect.value
  }
  w = clampWidth(w)
  h = w / aspect.value
  size.value = { w, h }
  pos.value = { x: Math.max(0, vp.w - w - MARGIN), y: MARGIN }
}

// Reconnect the stream when the video is mounted via v-if
watch([videoRef, () => props.stream], ([video, stream]) => {
  playStream(video, stream)
  syncAspect()
}, { immediate: true })

// --- Dragging ---------------------------------------------------------------
let dragStart = { x: 0, y: 0, winX: 0, winY: 0 }

function onDragStart(e: PointerEvent) {
  if ((e.target as HTMLElement).closest('button')) return
  dragging.value = true
  dragStart = { x: e.clientX, y: e.clientY, winX: pos.value.x, winY: pos.value.y }
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
}

function onDragMove(e: PointerEvent) {
  if (!dragging.value) return
  const dx = e.clientX - dragStart.x
  const dy = e.clientY - dragStart.y
  pos.value = clampPos(dragStart.winX + dx, dragStart.winY + dy)
}

function onDragEnd() {
  dragging.value = false
}

// --- Resizing (aspect ratio locked) -----------------------------------------
let resizeStart = { x: 0, y: 0, w: 0, h: 0 }

function onResizeStart(e: PointerEvent) {
  e.preventDefault()
  e.stopPropagation()
  resizing.value = true
  resizeStart = { x: e.clientX, y: e.clientY, w: size.value.w, h: size.value.h }
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
}

function onResizeMove(e: PointerEvent) {
  if (!resizing.value) return
  const dx = e.clientX - resizeStart.x
  const dy = e.clientY - resizeStart.y
  // drive the size by the dominant drag direction, keeping the aspect ratio
  const fromX = resizeStart.w + dx
  const fromY = (resizeStart.h + dy) * aspect.value
  const w = clampWidth(Math.abs(dx) >= Math.abs(dy) ? fromX : fromY)
  const h = w / aspect.value
  size.value = { w, h }
  pos.value = clampPos(pos.value.x, pos.value.y)
}

function onResizeEnd() {
  resizing.value = false
}

function onViewportResize() {
  const w = clampWidth(size.value.w)
  size.value = { w, h: w / aspect.value }
  pos.value = clampPos(pos.value.x, pos.value.y)
}

onMounted(() => {
  initLayout()
  window.addEventListener('resize', onViewportResize)
})
onUnmounted(() => window.removeEventListener('resize', onViewportResize))

function toggleMinimized() {
  minimized.value = !minimized.value
}

const windowStyle = computed(() => ({
  left: `${pos.value.x}px`,
  top: `${pos.value.y}px`,
  width: `${size.value.w}px`,
}))
const videoStyle = computed(() => ({
  width: `${size.value.w}px`,
  height: `${size.value.h}px`,
}))
</script>

<template>
  <div
    v-if="!minimized"
    class="cam-float"
    :class="{ dragging, resizing }"
    :style="windowStyle"
  >
    <div
      class="cam-float-header"
      @pointerdown="onDragStart"
      @pointermove="onDragMove"
      @pointerup="onDragEnd"
      @pointercancel="onDragEnd"
    >
      <span class="cam-float-title">📷 {{ $t('arkanoid.camera') }}</span>
      <button class="cam-float-btn" :title="$t('arkanoid.minimize')" @pointerdown.stop @click.stop="toggleMinimized">—</button>
      <button class="cam-float-btn" :title="$t('arkanoid.camOff')" @pointerdown.stop @click.stop="emit('close')">✕</button>
    </div>
    <video
      ref="videoRef"
      class="cam-float-video"
      :style="videoStyle"
      muted
      playsinline
      autoplay
      @loadedmetadata="syncAspect"
    />
    <div
      class="cam-float-resize"
      :title="$t('arkanoid.camera')"
      @pointerdown="onResizeStart"
      @pointermove="onResizeMove"
      @pointerup="onResizeEnd"
      @pointercancel="onResizeEnd"
    />
  </div>

  <!-- Minimised window -->
  <button
    v-else
    class="cam-float-min"
    :style="{ left: pos.x + 'px', top: pos.y + 'px' }"
    :title="$t('arkanoid.expandCamera')"
    @click="toggleMinimized"
  >
    📷
  </button>
</template>

<style scoped>
.cam-float {
  position: fixed;
  z-index: 10000;
  border-radius: 12px;
  overflow: hidden;
  background: rgba(10, 14, 30, 0.92);
  border: 1px solid rgba(125, 211, 252, 0.35);
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.6), 0 0 18px rgba(56, 189, 248, 0.2);
}

.cam-float.dragging { opacity: 0.9; }
.cam-float.resizing { user-select: none; }

.cam-float-header {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 6px 8px;
  background: rgba(15, 20, 40, 0.95);
  cursor: grab;
  touch-action: none;
}

.cam-float-header:active { cursor: grabbing; }

.cam-float-title {
  flex: 1;
  font-size: 12px;
  color: #94a3b8;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cam-float-btn {
  width: 24px;
  height: 24px;
  border: none;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.08);
  color: #e2e8f0;
  font-size: 12px;
  cursor: pointer;
  transition: background 0.15s;
}

.cam-float-btn:hover { background: rgba(255, 255, 255, 0.18); }

.cam-float-video {
  display: block;
  object-fit: cover;
  background: #0b1026;
  transform: scaleX(-1); /* mirrored, like a mirror */
}

/* Resize grip in the bottom-right corner */
.cam-float-resize {
  position: absolute;
  right: 0;
  bottom: 0;
  width: 18px;
  height: 18px;
  cursor: nwse-resize;
  touch-action: none;
  background:
    linear-gradient(135deg, transparent 45%, rgba(148, 163, 184, 0.7) 45%, rgba(148, 163, 184, 0.7) 55%, transparent 55%),
    linear-gradient(135deg, transparent 65%, rgba(148, 163, 184, 0.7) 65%, rgba(148, 163, 184, 0.7) 75%, transparent 75%);
}

.cam-float-min {
  position: fixed;
  z-index: 10000;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: 1px solid rgba(125, 211, 252, 0.35);
  background: rgba(10, 14, 30, 0.9);
  font-size: 18px;
  cursor: pointer;
  transition: transform 0.12s;
}

.cam-float-min:hover { transform: scale(1.1); }
</style>
