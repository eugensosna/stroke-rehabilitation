package ua.edu.zsea.sosna.stroke.landmarks;

/**
 * Detection of the 21 hand landmarks in a frame (fallback mode, docs/protocol-landmarks-ws.md).
 *
 * The production implementation is a gRPC client of the Python MediaPipe Hand Landmarker service (contract —
 * docs/proto/hand_landmarks.proto); until the service exists, {@link MockHandLandmarkDetector} is used.
 * The image is processed in memory and is never stored.
 */
public interface HandLandmarkDetector {

	/**
	 * @param image  compressed image (WebP or JPEG), downscaled, not mirrored
	 * @param width  width of the original webcam frame, px
	 * @param height height of the original frame, px
	 * @return the result; {@link HandDetection#none()} if no hand was found
	 * @throws DetectorUnavailableException the recognition service is unavailable
	 */
	HandDetection detect(byte[] image, int width, int height);

}
