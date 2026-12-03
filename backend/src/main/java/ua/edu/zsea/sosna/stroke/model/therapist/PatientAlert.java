package ua.edu.zsea.sosna.stroke.model.therapist;

import java.util.List;

/**
 * What the specialist should pay attention to.
 *
 * @param exercises exercises concerned; empty — the alert is about the training as a whole
 * @param value     days without training, completed share of the plan (%) or drop of the success rate (points)
 */
public record PatientAlert(Type type, List<String> exercises, Integer value) {

	public enum Type {
		/** All control metrics of the exercise have too small a calibration range */
		EXERCISE_UNAVAILABLE,
		/** No training for several days */
		INACTIVE,
		/** Less than half of the planned series completed on the previous days */
		PLAN_MISSED,
		/** The success rate dropped noticeably in comparison with the previous week */
		SUCCESS_DROP
	}

}
