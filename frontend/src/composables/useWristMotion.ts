import { WristTracker } from '@/composables/WristTracker'
import type { MotionResult, Point2D } from '@/types/game'

// Wrist movement tracker: movement finished / hand still -> onMove
export function useWristMotion(onMove: (point: Point2D) => void) {
  const handleMotionComplete = (result: MotionResult) => {
    console.log("Movement finished:", {
      durationMs: result.durationMs,
      distance: result.distance.toFixed(4),
      from: result.startPoint,
      to: result.endPoint,
    })
    onMove(result.endPoint)
  }

  const handleStationary = (point: Point2D) => {
    console.log("Hand is still or trembling (once per second):", point)
    onMove(point)
  }

  const tracker = new WristTracker(
    handleMotionComplete,
    handleStationary,
    0.03, // Threshold to start a movement
    0.008, // Threshold for filtering tremor
  )

  const printStatistics = () => {
    console.log("--- WRIST MOVEMENT STATISTICS ---")
    console.log("Total movements:", tracker.getHistory().length)
    console.log("Longest movement:", tracker.getLongestMotion())
    console.log("Fastest movement:", tracker.getFastestMotion())
    console.log("Average movement length:", tracker.getAverageDistance().toFixed(4))
    console.log("Average movement speed:", tracker.getAverageSpeed().toFixed(6))
  }

  return { tracker, printStatistics }
}
