import { onMounted, onUnmounted, readonly, ref, watch } from 'vue'

/** Tablets and phones (touch is the main input) and narrow windows: there is no room for a camera column */
const COMPACT_QUERY = '(max-width: 1279px), (pointer: coarse)'
const STORAGE_KEY = 'exercise.cameraVisibility'

export const CAMERA_VISIBILITY = { min: 0.1, max: 0.8, step: 0.05, default: 0.4 } as const

/** Saved value within the limits; anything invalid — the default one */
export function parseCameraVisibility(raw: string | null): number {
  const v = raw === null || raw.trim() === '' ? NaN : Number(raw)
  return v >= CAMERA_VISIBILITY.min && v <= CAMERA_VISIBILITY.max ? v : CAMERA_VISIBILITY.default
}

function load(): number {
  try {
    return parseCameraVisibility(localStorage.getItem(STORAGE_KEY))
  } catch {
    return CAMERA_VISIBILITY.default
  }
}

/**
 * Full-screen view for small screens. In the calibration the camera image is behind the semi-transparent instructions:
 * `cameraVisibility` is how much of the camera shows through them; it is remembered on the device.
 */
export function useCompactGameView() {
  const media = window.matchMedia(COMPACT_QUERY)
  const compact = ref(media.matches)
  const cameraVisibility = ref(load())

  const update = () => (compact.value = media.matches)
  onMounted(() => media.addEventListener('change', update))
  onUnmounted(() => media.removeEventListener('change', update))

  watch(cameraVisibility, (v) => {
    try {
      localStorage.setItem(STORAGE_KEY, String(v))
    } catch {
      // private mode / blocked storage — the setting is simply not saved
    }
  })

  return { compact: readonly(compact), cameraVisibility }
}
