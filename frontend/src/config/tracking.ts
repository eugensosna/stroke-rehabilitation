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
   * MediaPipe determines handedness assuming the input frame is mirrored (front camera).
   * We pass the frame unmirrored, so the label must be swapped for the patient's right hand to be `Right`.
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
  invertHandedness: true,
  fpsWindowS: 2,
  minFps: 12,
  cameraWidth: 1280,
  cameraHeight: 720,
}
