/**
 * Parameters of the landmark source (task 1). They are tuned experimentally in chapter 3,
 * so they are collected in one object with default values.
 */

/** Pinned version of @mediapipe/tasks-vision — must match package.json */
export const TASKS_VISION_VERSION = '1.2.2'

export interface TrackingConfig {
  /** Directory of the MediaPipe Tasks Vision WASM files (pinned version) */
  wasmBaseUrl: string
  /** Hand Landmarker model (pinned version float16/1) */
  modelAssetPath: string
  /** Compute delegate of the model */
  delegate: 'GPU' | 'CPU'
  /** Minimum confidence of hand detection and tracking */
  minDetectionConfidence: number
  minTrackingConfidence: number
  minPresenceConfidence: number
  /**
   * Swap the Left/Right labels of the model. Not needed: since tasks-vision 1.x the label is the hand of the person in
   * an unmirrored frame, and that is what we pass (0.10.x expected a mirrored one). Checked on recordings of both hands.
   */
  invertHandedness: boolean
  /** Averaging interval of the processing rate and the share of frames with a hand, s */
  fpsWindowS: number
  /** Minimum processing rate, frames/s; for the indicator in the dev panel */
  minFps: number
  /** Resolution requested from the webcam */
  cameraWidth: number
  cameraHeight: number
}

export const DEFAULT_TRACKING_CONFIG: TrackingConfig = {
  wasmBaseUrl: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${TASKS_VISION_VERSION}/wasm`,
  modelAssetPath:
    'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
  delegate: 'GPU',
  minDetectionConfidence: 0.5,
  minTrackingConfidence: 0.5,
  minPresenceConfidence: 0.5,
  invertHandedness: false,
  fpsWindowS: 2,
  minFps: 12,
  cameraWidth: 1280,
  cameraHeight: 720,
}
