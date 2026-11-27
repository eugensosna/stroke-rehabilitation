import { onMounted, onUnmounted, ref, watch, type Ref } from 'vue'
import { useGameSession } from '@/composables/useGameSession'
import { useHandLandmarks } from '@/composables/useHandLandmarks'
import { wristPoint } from '@/utils/wristPoint'
import { useWristMotion } from '@/composables/useWristMotion'
import type { useWebcamStream } from '@/composables/useWebcamStream'
import { H, W } from './config'

const HAND_LOST_MS = 500 // no hand in the frame for longer — mouse/keys take control

export interface WristPaddleOptions {
  gameName: string
  /** Movements are recorded only during the game */
  isPlaying: () => boolean
  /** true — the camera stream is still needed (camera view), do not stop it when disabling */
  keepStream: () => boolean
  /** Enable hand control right after the page loads */
  enabledDetection?: boolean
}

// Paddle control with the wrist (MediaPipe Hand Landmarker, as in GameArcade1) + movement statistics
export function useWristPaddle(
  videoRef: Ref<HTMLVideoElement | null>,
  webcam: ReturnType<typeof useWebcamStream>,
  options: WristPaddleOptions,
) {
  const enabled = ref(false)
  let handX = W / 2
  let handY = 0
  let handSeenAt = 0

  // The paddle moves every frame in the engine; the tracker only collects movement statistics
  const { tracker, printStatistics } = useWristMotion(() => {})
  const session = useGameSession(options.gameName, () => tracker.getHistory())

  // the camera stream is managed by useWebcamStream, so we do not request our own camera
  const hands = useHandLandmarks(videoRef, { autoCamera: false })
  hands.onFrame((frame) => {
    // the model frame is not mirrored; the screen and the field are mirrored
    const point = wristPoint(frame)
    if (!point) return
    handX = point.x * W
    handY = point.y * H
    handSeenAt = performance.now()
    if (options.isPlaying()) tracker.update(point.x, point.y)
  })

  const isActive = () => enabled.value && performance.now() - handSeenAt < HAND_LOST_MS

  /** Paddle centre following the wrist, or null if there is no hand */
  const targetX = () => (isActive() ? handX : null)

  function disable() {
    enabled.value = false
    hands.stop()
  }

  async function enable() {
    if (enabled.value) return
    if (!(await webcam.enable())) return
    enabled.value = true
    void hands.start()
  }

  async function toggle() {
    if (enabled.value) {
      disable()
      if (!options.keepStream()) webcam.stop()
      return
    }
    await enable()
  }

  onMounted(() => {
    if (options.enabledDetection) void enable()
  })

  // the camera was turned off — hand control too
  watch(webcam.stream, (stream) => {
    if (!stream && enabled.value) disable()
  })

  onUnmounted(() => hands.stop())

  /** Wrist marker — feedback showing where the hand "points" */
  function drawMarker(c: CanvasRenderingContext2D) {
    if (!isActive()) return
    c.save()
    c.strokeStyle = 'rgba(248, 113, 113, 0.8)'
    c.lineWidth = 3
    c.beginPath()
    c.arc(handX, handY, 12, 0, Math.PI * 2)
    c.stroke()
    c.restore()
  }

  /** Save the previous session; start a new one only if the hand is in control */
  function beginSession() {
    endSession()
    if (!enabled.value) return
    // count only movements made during the game
    tracker.clearHistory()
    session.begin()
  }

  function endSession() {
    printStatistics()
    session.save()
  }

  return {
    enabled,
    saveStatus: session.saveStatus,
    toggle,
    targetX,
    drawMarker,
    beginSession,
    endSession,
  }
}
