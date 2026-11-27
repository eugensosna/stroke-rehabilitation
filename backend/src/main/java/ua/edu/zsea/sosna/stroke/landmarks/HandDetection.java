package ua.edu.zsea.sosna.stroke.landmarks;

/**
 * Recognition result for one hand.
 *
 * @param handedness MediaPipe hand label as is ("Left" / "Right") or null
 * @param landmarks  21 triples [x, y, z] in MediaPipe normalised coordinates, or null — no hand
 */
public record HandDetection(String handedness, double[][] landmarks) {

	public static final int LANDMARK_COUNT = 21;

	public static HandDetection none() {
		return new HandDetection(null, null);
	}

}
