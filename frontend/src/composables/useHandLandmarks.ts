/**
 * Source of hand landmarks (task 1).
 *
 * Recognition runs only locally in the browser (MediaPipe Hand Landmarker, WASM).
 * The server-side (fallback) mode is temporarily disabled.
 * The model receives the unmirrored frame; only the on-screen image is mirrored (CSS).
 */
import { getCurrentInstance, onUnmounted, readonly, ref, shallowRef, toValue, type MaybeRefOrGetter, type Ref } from 'vue'
import { FilesetResolver, HandLandmarker, type HandLandmarkerResult } from '@mediapipe/tasks-vision'
import { DEFAULT_TRACKING_CONFIG, type TrackingConfig } from '@/config/tracking'
import type { HandFrame, Handedness, Landmark, TrackingMode } from '@/types/landmarks'
import { HandPairTracker, HandSelector, withoutDuplicates, type DetectedHand } from '@/utils/handSelector'
import { FrameStats } from '@/utils/frameStats'
import { demoHandedness, demoHands, demoLandmarks, isDemoMode } from '@/dev/demoHand'
import { t } from '@/i18n'

export interface HandLandmarksOptions {
  config?: Partial<TrackingConfig>
  /** Request the webcam if the <video> has no stream yet (default true) */
  autoCamera?: boolean
  /**
   * The patient's hand to follow. When the option is set, two hands are searched for and only the given one gets into
   * the frame; null — not chosen yet: any hand, `visibleHands` tells which ones are visible.
   */
  hand?: MaybeRefOrGetter<Handedness | null>
  /** 'both' — the game is played with two hands: the frame has the points of each of them (`hands`) */
  hands?: 'one' | 'both'
  /** Frames in a row before the label of a followed hand changes */
  handSwitchFrames?: number
}

type FrameListener = (frame: HandFrame) => void

// The model is loaded once and shared by all pages
let landmarkerPromise: Promise<HandLandmarker> | null = null

function loadLandmarker(cfg: TrackingConfig): Promise<HandLandmarker> {
  landmarkerPromise ??= (async () => {
    const fileset = await FilesetResolver.forVisionTasks(cfg.wasmBaseUrl)
    const create = (delegate: 'GPU' | 'CPU') =>
      HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: cfg.modelAssetPath, delegate },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: cfg.minDetectionConfidence,
        minTrackingConfidence: cfg.minTrackingConfidence,
        minHandPresenceConfidence: cfg.minPresenceConfidence,
      })
    try {
      return await create(cfg.delegate)
    } catch (err) {
      if (cfg.delegate === 'CPU') throw err
      console.warn('GPU delegate unavailable, falling back to CPU', err)
      return create('CPU')
    }
  })().catch((err) => {
    landmarkerPromise = null
    throw err
  })
  return landmarkerPromise
}

/** numHands of the shared model; one hand unless the current page needs two */
let modelHands = 1

async function setModelHands(landmarker: HandLandmarker, n: number): Promise<void> {
  if (modelHands === n) return
  modelHands = n
  await landmarker.setOptions({ numHands: n })
}

function fixHandedness(label: string | undefined, invert: boolean): Handedness | null {
  if (label !== 'Left' && label !== 'Right') return null
  if (!invert) return label
  return label === 'Left' ? 'Right' : 'Left'
}

function describeCameraError(err: unknown): string {
  const name = (err as DOMException)?.name
  if (name === 'NotAllowedError') return t('camera.notAllowed')
  if (name === 'NotFoundError') return t('camera.notFound')
  if (name === 'NotReadableError') return t('camera.busy')
  return t('camera.unavailable')
}

export function useHandLandmarks(videoRef: Readonly<Ref<HTMLVideoElement | null>>, options: HandLandmarksOptions = {}) {
  const cfg: TrackingConfig = { ...DEFAULT_TRACKING_CONFIG, ...options.config }

  const mode = ref<TrackingMode>('local')
  const fps = ref(0)
  const detectionRate = ref(0)
  const lastFrame = shallowRef<HandFrame | null>(null)
  const error = ref<string | null>(null)
  const loading = ref(false)
  const running = ref(false)

  const frameListeners = new Set<FrameListener>()
  const stats = new FrameStats(cfg.fpsWindowS * 1000, cfg.minFps)

  const both = options.hands === 'both'
  const numHands = both || options.hand !== undefined ? 2 : 1
  const selector = new HandSelector(options.handSwitchFrames ?? 5)
  const pair = new HandPairTracker(options.handSwitchFrames ?? 5)

  let landmarker: HandLandmarker | null = null
  let ownStream: MediaStream | null = null
  let pumpId: number | null = null
  let isSending = false
  let lastVideoTime = -1
  let demoTimer: ReturnType<typeof setInterval> | null = null

  /** Subscribe to every processed frame; returns an unsubscribe function */
  function onFrame(cb: FrameListener): () => void {
    frameListeners.add(cb)
    return () => frameListeners.delete(cb)
  }

  function emit(frame: HandFrame) {
    lastFrame.value = frame
    stats.push(frame.timestamp, frame.landmarks !== null)
    fps.value = stats.fps
    detectionRate.value = stats.detectionRate
    frameListeners.forEach((cb) => cb(frame))
  }

  function frameFromLocal(result: HandLandmarkerResult, video: HTMLVideoElement, t: number): HandFrame {
    const hands = result.landmarks.map((pts, i) => ({
      landmarks: pts.map((p): Landmark => ({ x: p.x, y: p.y, z: p.z })),
      handedness: fixHandedness(result.handedness[i]?.[0]?.categoryName, cfg.invertHandedness),
    }))
    return frameOf(hands, video.videoWidth, video.videoHeight, t)
  }

  /** Frame with the only hand, with both or, if the hand is set, with that one */
  function frameOf(detected: DetectedHand[], width: number, height: number, timestamp: number): HandFrame {
    const frame = { width, height, timestamp, source: 'local' as const }
    if (both) {
      const aspect = width / height || 1
      const hands = withoutDuplicates(detected, aspect)
      const { left, right } = pair.update(hands, aspect)
      return {
        landmarks: hands[0]?.landmarks ?? null,
        handedness: hands[0]?.handedness ?? null,
        ...frame,
        hands: { left: left?.landmarks ?? null, right: right?.landmarks ?? null },
      }
    }
    if (options.hand === undefined) {
      return { landmarks: detected[0]?.landmarks ?? null, handedness: detected[0]?.handedness ?? null, ...frame }
    }
    const aspect = width / height || 1
    const hands = withoutDuplicates(detected, aspect)
    const wanted = toValue(options.hand)
    const hand = wanted === null ? hands[0] : selector.select(hands, wanted, aspect)
    return {
      landmarks: hand?.landmarks ?? null,
      // a momentary wrong label of the followed hand is not passed on
      handedness: hand ? (wanted ?? hand.handedness) : null,
      ...frame,
      visibleHands: hands.map((h) => h.handedness),
    }
  }

  async function ensureCamera(video: HTMLVideoElement): Promise<boolean> {
    if (video.srcObject) {
      if (video.paused) await video.play().catch(() => {})
      return true
    }
    if (options.autoCamera === false) return false
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('not-supported')
      ownStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: cfg.cameraWidth }, height: { ideal: cfg.cameraHeight }, facingMode: 'user' },
        audio: false,
      })
      video.srcObject = ownStream
      await video.play().catch(() => {})
      return true
    } catch (err) {
      error.value = describeCameraError(err)
      return false
    }
  }

  // Frame submission loop (chapter 3, listing "Frame submission loop"):
  // frames are submitted in a requestAnimationFrame loop; while the model is busy, the frame is skipped
  const pump = async () => {
    pumpId = requestAnimationFrame(pump)
    const video = videoRef.value
    if (isSending || !video) return
    if (video.readyState < 2) return
    // the same video frame has already been processed (rAF is faster than the camera)
    if (video.currentTime === lastVideoTime) return
    lastVideoTime = video.currentTime
    const t = performance.now()

    if (!landmarker) return
    isSending = true
    try {
      await setModelHands(landmarker, numHands)
      // the page may have been left in the meantime
      if (!running.value) return
      const result = landmarker.detectForVideo(video, t)
      emit(frameFromLocal(result, video, t))
    } catch (err) {
      console.error(err)
    } finally {
      isSending = false
    }
  }

  async function start(): Promise<boolean> {
    if (running.value) return true
    if (isDemoMode()) {
      // dev: synthetic hand instead of the webcam and the model
      const t0 = performance.now()
      demoTimer = setInterval(() => {
        const t = performance.now()
        const s = (t - t0) / 1000
        const hands = both ? demoHands(s, 1280, 720) : [{ landmarks: demoLandmarks(s, 1280, 720), handedness: demoHandedness() }]
        emit(frameOf(hands, 1280, 720, t))
      }, 33)
      running.value = true
      return true
    }
    const video = videoRef.value
    if (!video) return false
    error.value = null
    loading.value = true
    try {
      if (!(await ensureCamera(video))) return false
      try {
        landmarker = await loadLandmarker(cfg)
      } catch (err) {
        console.error(err)
        error.value = t('camera.modelError')
        return false
      }
      stats.reset()
      selector.reset()
      pair.reset()
      lastVideoTime = -1
      running.value = true
      void pump()
      return true
    } finally {
      loading.value = false
    }
  }

  function stop(): void {
    if (demoTimer !== null) clearInterval(demoTimer)
    demoTimer = null
    if (pumpId !== null) cancelAnimationFrame(pumpId)
    pumpId = null
    running.value = false
    isSending = false
    // the other pages look for one hand
    if (landmarker) void setModelHands(landmarker, 1).catch((err) => console.error(err))
    if (ownStream) {
      ownStream.getTracks().forEach((t) => t.stop())
      if (videoRef.value?.srcObject === ownStream) videoRef.value.srcObject = null
      ownStream = null
    }
  }


  if (getCurrentInstance()) onUnmounted(stop)

  return {
    start,
    stop,
    onFrame,
    mode: readonly(mode),
    fps: readonly(fps),
    detectionRate: readonly(detectionRate),
    lastFrame,
    error,
    loading: readonly(loading),
    running: readonly(running),
    config: cfg,
  }
}

export type HandLandmarksSource = ReturnType<typeof useHandLandmarks>
