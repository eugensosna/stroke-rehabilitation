/**
 * Recording mode for experiments (dev only, enabled by the `?record=1` parameter).
 * Stores all HandFrames of the session and exports them as JSON — without images.
 */
import { getCurrentInstance, onUnmounted, ref } from 'vue'
import type { HandLandmarksSource } from '@/composables/useHandLandmarks'
import type { HandFrame, HandRecording } from '@/types/landmarks'

/** Recording mode is on: dev build and the ?record=1 parameter */
export function isRecordingEnabled(): boolean {
  if (!import.meta.env.DEV) return false
  return new URLSearchParams(window.location.search).get('record') === '1'
}

export function useHandRecorder(source: Pick<HandLandmarksSource, 'onFrame'>) {
  const enabled = isRecordingEnabled()
  const count = ref(0)
  const frames: HandFrame[] = []

  const off = enabled
    ? source.onFrame((frame) => {
        frames.push(frame)
        count.value = frames.length
      })
    : () => {}

  function clear() {
    frames.length = 0
    count.value = 0
  }

  /** Export the recording to a JSON file */
  function download() {
    const recording: HandRecording = {
      version: 1,
      createdAt: new Date().toISOString(),
      userAgent: navigator.userAgent,
      frames,
    }
    const blob = new Blob([JSON.stringify(recording)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `hand-recording-${recording.createdAt.replace(/[:.]/g, '-')}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  if (getCurrentInstance()) onUnmounted(off)

  return { enabled, count, download, clear }
}
