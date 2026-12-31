package ua.edu.zsea.sosna.stroke.service;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

class ExercisePayloadsTest {

	private final JsonMapper mapper = JsonMapper.builder().build();

	private JsonNode json(final String s) {
		return mapper.readTree(s);
	}

	private static final String MIN = """
			{"exerciseId":"keypad","startedAt":"2026-11-13T10:00:00Z","attempts":0,"successes":0,
			 "startLevel":1,"endLevel":1,"repetitions":[]}""";

	@Test
	void minimalSeriesIsValid() {
		assertThatCode(() -> ExercisePayloads.validateSeries(json(MIN))).doesNotThrowAnyException();
	}

	@Test
	void tennisSeriesIsValid() {
		final String body = MIN.replace("keypad", "tennis").replace("\"repetitions\":[]",
				"\"assistedCount\":0,\"playingHand\":\"left\",\"repetitions\":[{\"metric\":\"Y\",\"assisted\":false}]");
		assertThatCode(() -> ExercisePayloads.validateSeries(json(body))).doesNotThrowAnyException();
		assertThatCode(() -> ExercisePayloads.validateCalibration(json("""
				{"kind":"full","ranges":{"Y":{"xr":0.25,"xg":0.75,"unavailable":false}}}"""))).doesNotThrowAnyException();
	}

	@Test
	void fruitsSeriesIsValid() {
		final String body = MIN.replace("keypad", "fruits").replace("\"repetitions\":[]",
				"\"assistedCount\":0,\"endReason\":\"bomb\",\"helperShare\":12.5,"
						+ "\"repetitions\":[{\"metric\":\"X\",\"amplitude\":0.4,\"amplitudeY\":0.3}]");
		assertThatCode(() -> ExercisePayloads.validateSeries(json(body))).doesNotThrowAnyException();
	}

	@Test
	void balloonPopSeriesIsValid() {
		final String side = "{\"attempts\":1,\"own\":1,\"assisted\":0,\"meanReachTimeS\":2.4,\"meanPathEfficiency\":null}";
		final String body = MIN.replace("keypad", "balloonPop").replace("\"repetitions\":[]",
				"\"sides\":{\"left\":" + side + ",\"right\":" + side + "},"
						+ "\"repetitions\":[{\"metric\":\"X\",\"side\":\"left\",\"hand\":null,\"failReason\":\"cactus\"},"
						+ "{\"metric\":\"X\",\"side\":\"right\",\"hand\":\"left\",\"assisted\":true,\"reachTimeS\":2.4,\"pathEfficiency\":0.8}]");
		assertThatCode(() -> ExercisePayloads.validateSeries(json(body))).doesNotThrowAnyException();
	}

	@Test
	void waterSeriesAndRotationRangesAreValid() {
		final String body = MIN.replace("keypad", "water").replace("\"repetitions\":[]",
				"\"assistedCount\":0,\"playingHand\":\"right\",\"meanFillError\":0.05,"
						+ "\"repetitions\":[{\"metric\":\"R\",\"fillError\":-0.03,\"pourCount\":2}]");
		assertThatCode(() -> ExercisePayloads.validateSeries(json(body))).doesNotThrowAnyException();
		final String ranges = """
				{"kind":"short","ranges":{"R_left_inward":{"xr":0.1,"xg":0.7,"unavailable":false}}}""";
		assertThatCode(() -> ExercisePayloads.validateCalibration(json(ranges))).doesNotThrowAnyException();
		assertThatThrownBy(() -> ExercisePayloads.validateCalibration(json(ranges.replace("left", "third"))))
				.isInstanceOf(ResponseStatusException.class);
	}

	@Test
	void nestedForbiddenFieldsAreRejected() {
		for (final String field : new String[] { "landmarks", "image", "frames" }) {
			final String body = MIN.replace("\"repetitions\":[]",
					"\"repetitions\":[{\"x\":{\"" + field + "\":1}}]");
			assertThatThrownBy(() -> ExercisePayloads.validateSeries(json(body)))
					.isInstanceOf(ResponseStatusException.class);
		}
	}

	@Test
	void missingOrWrongFieldsAreRejected() {
		assertThatThrownBy(() -> ExercisePayloads.validateSeries(json("[]")))
				.isInstanceOf(ResponseStatusException.class);
		assertThatThrownBy(() -> ExercisePayloads.validateSeries(json(MIN.replace("\"attempts\":0,", ""))))
				.isInstanceOf(ResponseStatusException.class);
		assertThatThrownBy(() -> ExercisePayloads.validateSeries(json(MIN.replace("2026-11-13T10:00:00Z", "вчора"))))
				.isInstanceOf(ResponseStatusException.class);
		assertThatThrownBy(() -> ExercisePayloads.validateSeries(json(MIN.replace("\"endLevel\":1", "\"endLevel\":0"))))
				.isInstanceOf(ResponseStatusException.class);
	}

	@Test
	void calibrationRangesAreChecked() {
		final String ok = """
				{"kind":"full","ranges":{"Z":{"xr":0,"xg":0.2,"unavailable":false}}}""";
		assertThatCode(() -> ExercisePayloads.validateCalibration(json(ok))).doesNotThrowAnyException();
		assertThatThrownBy(() -> ExercisePayloads.validateCalibration(json(ok.replace("\"xg\":0.2,", ""))))
				.isInstanceOf(ResponseStatusException.class);
		assertThatThrownBy(() -> ExercisePayloads.validateCalibration(json(ok.replace("full", "half"))))
				.isInstanceOf(ResponseStatusException.class);
	}

	@Test
	void settingsAreChecked() {
		final String ok = """
				{"exercises":["pinch","opposition"],"repetitionsPerSeries":10,
				 "levels":{"Lmin":1,"Lmax":10,"thetaG1":0.5,"dTheta":0.05,"tHold1":0.5,"dTHold":0.15,
				   "tMax1":8,"dTMax":0.5,"tMaxMin":2},
				 "isolationMin":{"1":0.6,"2":0.6,"3":0.4,"4":0.4,"5":0.5},
				 "dxMin":{"distance":0.15,"openness":0.15,"flexion":0.35},"targetFrequencyHz":0.25}""";
		assertThatCode(() -> ExercisePayloads.validateSettings(json(ok))).doesNotThrowAnyException();
		// saved before the rotation appeared (above) and after it
		final String roll = ok.replace("\"flexion\":0.35", "\"flexion\":0.35,\"roll\":0.35")
				.replace("\"exercises\"", "\"rollDirection\":\"outward\",\"dxMinByMetric\":{\"R\":0.4},\"exercises\"");
		assertThatCode(() -> ExercisePayloads.validateSettings(json(roll))).doesNotThrowAnyException();
		assertThatThrownBy(() -> ExercisePayloads.validateSettings(json(roll.replace("outward", "up"))))
				.isInstanceOf(ResponseStatusException.class);
		final String[][] wrong = { { "\"pinch\",", "\"opposition\"," }, { "\"pinch\"", "\"juggling\"" },
				{ "[\"pinch\",\"opposition\"]", "[]" }, { "\"Lmin\":1", "\"Lmin\":11" },
				{ "\"thetaG1\":0.5", "\"thetaG1\":1.5" }, { "\"thetaG1\":0.5", "\"thetaG1\":\"a\"" },
				// hold time at level 10 exceeds the allowed time of the attempt
				{ "\"dTHold\":0.15", "\"dTHold\":1" }, { "\"5\":0.5", "\"6\":0.5" },
				{ "\"flexion\":0.35", "\"position\":0.35" }, { "\"exercises\"", "\"extra\":1,\"exercises\"" } };
		for (final String[] w : wrong) {
			assertThatThrownBy(() -> ExercisePayloads.validateSettings(json(ok.replace(w[0], w[1])))).as(w[1])
					.isInstanceOf(ResponseStatusException.class);
		}
	}

	@Test
	void exerciseOwnValuesAreChecked() {
		final String levels = """
				{"Lmin":1,"Lmax":10,"thetaG1":0.5,"dTheta":0.05,"tHold1":0.5,"dTHold":0.15,
				 "tMax1":8,"dTMax":0.5,"tMaxMin":2}""";
		final String ok = """
				{"exercises":["pinch"],"repetitionsPerSeries":10,"levels":%1$s,
				 "isolationMin":{"1":0.6,"2":0.6,"3":0.4,"4":0.4,"5":0.5},
				 "dxMin":{"distance":0.15,"openness":0.15,"flexion":0.35},"targetFrequencyHz":0.25,
				 "dxMinByMetric":{"d2":0.2,"Phi5":0.3},
				 "perExercise":{"pinch":{"repetitionsPerSeries":5,"targetFrequencyHz":0.2,"levels":%1$s}}}"""
				.formatted(levels);
		assertThatCode(() -> ExercisePayloads.validateSettings(json(ok))).doesNotThrowAnyException();
		for (final String[] w : new String[][] { { "\"repetitionsPerSeries\":5,", "" },
				{ "\"perExercise\":{\"pinch\"", "\"perExercise\":{\"juggling\"" },
				{ "\"repetitionsPerSeries\":5", "\"repetitionsPerSeries\":0" }, { "\"d2\":0.2", "\"d9\":0.2" },
				{ "\"d2\":0.2", "\"d2\":0" } }) {
			assertThatThrownBy(() -> ExercisePayloads.validateSettings(json(ok.replace(w[0], w[1])))).as(w[1])
					.isInstanceOf(ResponseStatusException.class);
		}
	}

}
