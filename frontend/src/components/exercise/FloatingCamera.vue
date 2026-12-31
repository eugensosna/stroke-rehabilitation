<script setup lang="ts">
/**
 * Floating camera window: it can be dragged, resized and collapsed, and becomes transparent over the game.
 * The <video> is the frame source for the hand recognition, so the collapsed window only hides it:
 * the element must stay mounted and rendered.
 */
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { Blend, Camera, Minimize2, MoveDiagonal2, Volume2, VolumeX } from 'lucide-vue-next'
import CameraThumbnail from './CameraThumbnail.vue'
import type { HandFrame } from '@/types/landmarks'
import {
  clampPosition,
  DEFAULT_TRANSPARENCY,
  fitSize,
  initialPosition,
  initialSize,
  overlaps,
  parseWindowPlace,
  parseTransparency,
  positionAt,
  shareOf,
  TRANSPARENCY_OPTIONS,
  type Transparency,
  type WindowPlace,
} from '@/utils/floatingCamera'

const props = defineProps<{
  frame: HandFrame | null
  highlight?: number[]
  label?: string
  /** Game surface: the window is transparent while it covers any part of it */
  game: HTMLElement | null
}>()
const sound = defineModel<boolean>('sound', { required: true })

const STORAGE_KEY = 'exercise.cameraTransparency'
const PLACE_KEY = 'exercise.cameraWindow'
const COLLAPSED = { w: 48, h: 48 }
/** Shorter movements are clicks, px */
const DRAG_THRESHOLD = 5
const KEY_STEP = 20

const root = ref<HTMLElement | null>(null)
const thumb = ref<InstanceType<typeof CameraThumbnail> | null>(null)
const video = computed(() => thumb.value?.video ?? null)

// ---------------------------------------------------------------- size and position
const viewport = () => ({ w: window.innerWidth, h: window.innerHeight })
const aspect = ref(4 / 3)
const size = ref(initialSize(aspect.value, viewport()))
const pos = ref(initialPosition(size.value, viewport()))
const collapsed = ref(false)
const box = computed(() => (collapsed.value ? COLLAPSED : size.value))
/** Where the user has put the window; null — not moved yet: the initial place and size are kept */
let place = loadPlace()

function loadPlace(): WindowPlace | null {
  try {
    return parseWindowPlace(localStorage.getItem(PLACE_KEY))
  } catch {
    return null
  }
}

/** After the user has moved or resized the window */
function savePlace(width = place?.width ?? null) {
  place = { ...shareOf(pos.value, box.value, viewport()), width }
  try {
    localStorage.setItem(PLACE_KEY, JSON.stringify(place))
  } catch {
    // private mode / blocked storage — the place is simply not saved
  }
}

function layout() {
  const vp = viewport()
  size.value = place?.width ? fitSize(place.width, aspect.value, vp) : initialSize(aspect.value, vp)
  pos.value = place ? positionAt(place, box.value, vp) : initialPosition(box.value, vp)
  updateGameRect()
}

/** The proportions are known when the camera is on and change when the phone is turned */
function syncAspect() {
  const v = video.value
  if (!v?.videoWidth || !v.videoHeight) return
  aspect.value = v.videoWidth / v.videoHeight
  layout()
}

function setCollapsed(value: boolean) {
  menuOpen.value = false
  // the bottom left corner stays in place
  const bottom = pos.value.y + box.value.h
  collapsed.value = value
  pos.value = clampPosition({ x: pos.value.x, y: bottom - box.value.h }, box.value, viewport())
  // the shares of the free space depend on the window size
  if (place) savePlace()
}

// ---------------------------------------------------------------- dragging and resizing
let gesture: { kind: 'move' | 'resize'; id: number; x: number; y: number; from: { x: number; y: number; w: number }; active: boolean } | null =
  null
let dragged = false

function onPointerDown(e: PointerEvent) {
  if (gesture || e.button !== 0) return
  const target = e.target as Element
  if (target.closest('.cam-menu')) return
  dragged = false
  gesture = {
    kind: target.closest('.cam-resize') ? 'resize' : 'move',
    id: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    from: { ...pos.value, w: size.value.w },
    active: false,
  }
}

function onPointerMove(e: PointerEvent) {
  if (!gesture || e.pointerId !== gesture.id) return
  const dx = e.clientX - gesture.x
  const dy = e.clientY - gesture.y
  if (!gesture.active) {
    if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return
    gesture.active = dragged = true
    menuOpen.value = false
  }
  if (gesture.kind === 'resize') {
    // the larger of the two movements sets the size, the proportions are kept
    resizeTo(gesture.from.w + (Math.abs(dx) >= Math.abs(dy) ? dx : dy * aspect.value))
  } else {
    pos.value = clampPosition({ x: gesture.from.x + dx, y: gesture.from.y + dy }, box.value, viewport())
  }
}

function onPointerEnd(e: PointerEvent) {
  if (gesture?.id !== e.pointerId) return
  if (gesture.active) savePlace(gesture.kind === 'resize' ? size.value.w : undefined)
  gesture = null
}

function resizeTo(width: number) {
  size.value = fitSize(width, aspect.value, viewport())
  pos.value = clampPosition(pos.value, size.value, viewport())
}

function resizeByKey(step: number) {
  resizeTo(size.value.w + step)
  savePlace(size.value.w)
}

/**
 * The window can be dragged by its icons too: on a phone they take most of it, and the browser moves a touch
 * to the nearest button. Such a movement does not press the icon (detail 0 — the keyboard).
 */
function onClickCapture(e: MouseEvent) {
  if (dragged && e.detail > 0) e.stopPropagation()
  dragged = false
}

// ---------------------------------------------------------------- transparency over the game
function loadTransparency(): Transparency {
  try {
    return parseTransparency(localStorage.getItem(STORAGE_KEY))
  } catch {
    return DEFAULT_TRANSPARENCY
  }
}
const transparency = ref(loadTransparency())
watch(transparency, (v) => {
  try {
    localStorage.setItem(STORAGE_KEY, String(v))
  } catch {
    // private mode / blocked storage — the setting is simply not saved
  }
})

const gameRect = ref<DOMRect | null>(null)
function updateGameRect() {
  gameRect.value = props.game?.getBoundingClientRect() ?? null
}
const overGame = computed(() => !!gameRect.value && overlaps(pos.value, box.value, gameRect.value))
const pictureOpacity = computed(() => {
  if (collapsed.value) return 0
  return overGame.value ? 1 - transparency.value / 100 : 1
})

const menuOpen = ref(false)
function choose(value: Transparency) {
  transparency.value = value
  menuOpen.value = false
}
/** The list opens towards the middle of the screen */
const menuClass = computed(() => ({
  below: pos.value.y < window.innerHeight / 2,
  right: pos.value.x + size.value.w / 2 > window.innerWidth / 2,
}))

function onOutside(e: PointerEvent) {
  if (!root.value?.contains(e.target as Node)) menuOpen.value = false
}
function onEscape(e: KeyboardEvent) {
  if (!menuOpen.value) return
  // Escape also cancels the automatic start; here it only closes the list
  e.stopPropagation()
  menuOpen.value = false
}

// the game moves when the page is scrolled or the blocks above it change
const observer = new ResizeObserver(updateGameRect)
watch(
  () => props.game,
  (el) => {
    observer.disconnect()
    observer.observe(document.body)
    if (el) observer.observe(el)
    updateGameRect()
  },
  { immediate: true, flush: 'post' },
)

onMounted(() => {
  // `resize` of the video: the camera proportions have changed
  video.value?.addEventListener('loadedmetadata', syncAspect)
  video.value?.addEventListener('resize', syncAspect)
  window.addEventListener('resize', layout)
  window.addEventListener('scroll', updateGameRect, { capture: true, passive: true })
  window.addEventListener('pointerdown', onOutside)
  // on the whole page: a quick movement leaves the window before it starts to follow the pointer
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerEnd)
  window.addEventListener('pointercancel', onPointerEnd)
  layout()
})
onUnmounted(() => {
  observer.disconnect()
  window.removeEventListener('resize', layout)
  window.removeEventListener('scroll', updateGameRect, { capture: true })
  window.removeEventListener('pointerdown', onOutside)
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', onPointerEnd)
  window.removeEventListener('pointercancel', onPointerEnd)
})

const style = computed(() => ({
  left: `${pos.value.x}px`,
  top: `${pos.value.y}px`,
  width: `${box.value.w}px`,
  height: `${box.value.h}px`,
  // a very small window has small icons, otherwise they would cover each other
  '--icon': `${Math.min(44, Math.max(24, size.value.w * 0.28), size.value.h / 2)}px`,
}))

defineExpose({ video })
</script>

<template>
  <!-- in <body>: above the sidebar and the full-screen exercise -->
  <Teleport to="body">
    <div
      ref="root"
      class="cam-window"
      :class="{ collapsed }"
      :style="style"
      data-testid="floating-camera"
      @pointerdown="onPointerDown"
      @click.capture="onClickCapture"
      @keydown.esc="onEscape"
    >
      <CameraThumbnail
        ref="thumb"
        class="cam-picture"
        :style="{ opacity: pictureOpacity }"
        :frame="frame"
        :highlight="highlight"
        :label="label"
      />

      <button
        v-if="collapsed"
        type="button"
        class="cam-expand"
        :title="$t('exercise.cameraExpand')"
        :aria-label="$t('exercise.cameraExpand')"
        @click="setCollapsed(false)"
      >
        <Camera aria-hidden="true" />
      </button>

      <template v-else>
        <div class="cam-bar">
          <button
            type="button"
            class="cam-icon"
            data-testid="camera-sound"
            :title="$t(sound ? 'exercise.soundOn' : 'exercise.soundOff')"
            :aria-label="$t(sound ? 'exercise.soundOn' : 'exercise.soundOff')"
            @click="sound = !sound"
          >
            <component :is="sound ? Volume2 : VolumeX" aria-hidden="true" />
          </button>
          <button
            type="button"
            class="cam-icon"
            data-testid="camera-transparency"
            :title="$t('exercise.cameraTransparency')"
            :aria-label="`${$t('exercise.cameraTransparency')}: ${transparency} %`"
            :aria-expanded="menuOpen"
            @click="menuOpen = !menuOpen"
          >
            <Blend aria-hidden="true" />
          </button>
          <button
            type="button"
            class="cam-icon"
            data-testid="camera-collapse"
            :title="$t('exercise.cameraCollapse')"
            :aria-label="$t('exercise.cameraCollapse')"
            @click="setCollapsed(true)"
          >
            <Minimize2 aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          class="cam-icon cam-resize"
          data-testid="camera-resize"
          :title="$t('exercise.cameraResize')"
          :aria-label="$t('exercise.cameraResize')"
          @keydown.right.prevent="resizeByKey(KEY_STEP)"
          @keydown.down.prevent="resizeByKey(KEY_STEP)"
          @keydown.left.prevent="resizeByKey(-KEY_STEP)"
          @keydown.up.prevent="resizeByKey(-KEY_STEP)"
        >
          <MoveDiagonal2 aria-hidden="true" />
        </button>

        <!-- scale of values: each step shows how transparent the window will be -->
        <div v-if="menuOpen" class="cam-menu" :class="menuClass" role="group" :aria-label="$t('exercise.cameraTransparency')">
          <span class="cam-menu-title">{{ $t('exercise.cameraTransparency') }}</span>
          <div class="cam-scale">
            <button
              v-for="value in TRANSPARENCY_OPTIONS"
              :key="value"
              type="button"
              class="cam-step"
              :aria-pressed="value === transparency"
              @click="choose(value)"
            >
              <span class="cam-step-bar" :style="{ opacity: 1 - value / 100 }" />
              {{ value }} %
            </button>
          </div>
        </div>
      </template>
    </div>
  </Teleport>
</template>

<style scoped>
.cam-window {
  position: fixed;
  z-index: 100000; /* the same as the full-screen exercise, but later in the document */
  cursor: grab;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}
.cam-window:active {
  cursor: grabbing;
}
.cam-picture {
  width: 100%;
  height: 100%;
  aspect-ratio: auto;
  border-radius: 12px;
  box-shadow: 0 4px 16px rgb(0 0 0 / 0.35);
  transition: opacity 0.2s;
}
.cam-bar {
  position: absolute;
  inset: 0 0 auto;
  display: flex;
  justify-content: space-between;
}
.cam-icon,
.cam-expand {
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  cursor: pointer;
}
.cam-icon {
  width: var(--icon);
  height: var(--icon);
  border-radius: 10px;
  background: rgb(15 23 42 / 0.35);
  opacity: 0.8;
}
.cam-icon:hover,
.cam-icon:focus-visible,
.cam-icon[aria-expanded='true'] {
  background: rgb(15 23 42 / 0.75);
  opacity: 1;
}
.cam-icon svg {
  width: 62%;
  height: 62%;
  /* the icon stays visible on a light picture and on the game */
  filter: drop-shadow(0 0 2px rgb(0 0 0 / 0.9));
}
.cam-resize {
  position: absolute;
  right: 0;
  bottom: 0;
  cursor: nwse-resize;
  touch-action: none;
}
.cam-expand {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: rgb(15 23 42 / 0.8);
  box-shadow: 0 4px 16px rgb(0 0 0 / 0.35);
  touch-action: none;
}
.cam-menu {
  position: absolute;
  bottom: calc(100% + 6px);
  left: 0;
  padding: 8px;
  border-radius: 12px;
  background: #0f172a;
  color: #fff;
  box-shadow: 0 4px 16px rgb(0 0 0 / 0.4);
  cursor: default;
}
.cam-menu.below {
  top: calc(100% + 6px);
  bottom: auto;
}
.cam-menu.right {
  right: 0;
  left: auto;
}
.cam-menu-title {
  display: block;
  margin-bottom: 4px;
  font-size: 1rem;
}
.cam-scale {
  display: flex;
  gap: 4px;
}
.cam-step {
  width: 60px;
  height: 52px;
  border: 2px solid transparent;
  border-radius: 8px;
  font-size: 1.0625rem;
  white-space: nowrap;
}
.cam-step:hover {
  background: rgb(255 255 255 / 0.12);
}
.cam-step[aria-pressed='true'] {
  border-color: #60a5fa;
  font-weight: 700;
}
.cam-step-bar {
  display: block;
  height: 10px;
  margin: 0 4px 4px;
  border-radius: 5px;
  background: #60a5fa;
}
</style>
