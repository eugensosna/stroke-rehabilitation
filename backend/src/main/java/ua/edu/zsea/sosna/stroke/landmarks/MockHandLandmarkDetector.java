package ua.edu.zsea.sosna.stroke.landmarks;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import lombok.extern.slf4j.Slf4j;

/**
 * Stub of the Python recognition service: the image is not analysed, a synthetic right hand is returned
 * that slowly opens and closes (4 s cycle). Allows testing the fallback mode end to end
 * without MediaPipe. Enabled while {@code stroke.landmarks.detector=mock} (default).
 */
@Component
@ConditionalOnProperty(name = "stroke.landmarks.detector", havingValue = "mock", matchIfMissing = true)
@Slf4j
public class MockHandLandmarkDetector implements HandLandmarkDetector {

	/** Finger directions from the wrist, rad (0 — up), for fingers 1..5 in a non-mirrored frame */
	private static final double[] FINGER_ANGLE = { 0.9, 0.28, 0.05, -0.18, -0.4 };
	/** Phalanx lengths in fractions of s (metacarpal, proximal, middle, distal) */
	private static final double[][] BONES = { { 0.45, 0.35, 0.3, 0.25 }, { 1.0, 0.45, 0.27, 0.22 },
			{ 1.0, 0.5, 0.32, 0.24 }, { 0.95, 0.46, 0.3, 0.22 }, { 0.88, 0.36, 0.22, 0.2 } };

	public MockHandLandmarkDetector() {
		log.warn("Hand recognition: stub (stroke.landmarks.detector=mock), the Python service is not used");
	}

	@Override
	public HandDetection detect(final byte[] image, final int width, final int height) {
		final double t = System.nanoTime() / 1e9;
		// degree of flexion 0..0.9
		final double flex = 0.45 * (1 - Math.cos(2 * Math.PI * t / 4));
		return new HandDetection("Left", hand(flex, width, height));
	}

	/**
	 * Synthetic hand in normalised coordinates: wrist at the bottom centre, s ≈ 0.22 of the frame height.
	 * Bending a joint by angle β shortens the phalanx in the frame plane (cos β) and moves it towards the camera (z).
	 * Label "Left" — as MediaPipe returns for the right hand in a non-mirrored frame.
	 *
	 * @param flex flexion in each joint, rad (thumb — half)
	 */
	static double[][] hand(final double flex, final int width, final int height) {
		final double w = Math.max(1, width);
		final double h = Math.max(1, height);
		final double s = 0.22 * h;
		final double[][] p = new double[HandDetection.LANDMARK_COUNT][];
		final double wx = 0.5 * w;
		final double wy = 0.82 * h;
		p[0] = new double[] { wx / w, wy / h, 0 };
		for (int k = 0; k < 5; k++) {
			final double dx = Math.sin(FINGER_ANGLE[k]);
			final double dy = -Math.cos(FINGER_ANGLE[k]);
			double x = wx;
			double y = wy;
			double z = 0;
			double bend = 0;
			for (int j = 0; j < 4; j++) {
				if (j > 0) {
					bend += (k == 0 ? 0.5 : 1.0) * flex;
				}
				final double len = BONES[k][j] * s;
				x += dx * len * Math.cos(bend);
				y += dy * len * Math.cos(bend);
				z -= len * Math.sin(bend);
				p[4 * k + j + 1] = new double[] { x / w, y / h, z / w };
			}
		}
		return p;
	}

}
