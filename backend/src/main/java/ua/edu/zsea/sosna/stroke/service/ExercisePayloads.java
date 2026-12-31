package ua.edu.zsea.sosna.stroke.service;

import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import tools.jackson.databind.JsonNode;
import ua.edu.zsea.sosna.stroke.util.Messages;

/**
 * Validation of exercise and calibration request bodies (contract — docs/api-exercise.md).
 *
 * Reports are stored as JSON, so key fields and size are checked. It is also guaranteed that hand
 * landmark coordinates or images never reach the server: a request with such fields is rejected.
 */
public final class ExercisePayloads {

	/** Client exercise identifiers */
	public static final Set<String> EXERCISE_IDS = Set.of("pinch", "opposition", "keypad", "openClose",
			"isolatedFinger", "arkanoid", "arkade2", "tennis", "fruits", "balloonPop", "water");

	/** Control metrics */
	public static final Set<String> CONTROL_METRICS = Set.of("d2", "d3", "d4", "d5", "O", "Phi1", "Phi2", "Phi3",
			"Phi4", "Phi5", "Z", "X", "Y", "R");

	/** The rotation R is calibrated for each hand and direction */
	static final List<String> ROLL_RANGES = List.of("R_right_inward", "R_left_inward", "R_right_outward",
			"R_left_outward");
	private static final Set<String> ROLL_DIRECTIONS = Set.of("inward", "outward");

	public static final Set<String> CALIBRATION_KINDS = Set.of("full", "short");

	/** Fields that may not appear in any report (landmark coordinates, frames) */
	static final Set<String> FORBIDDEN_FIELDS = Set.of("landmarks", "keypoints", "image", "images", "frame",
			"frames", "video");

	private static final Set<String> SETTINGS_FIELDS = Set.of("exercises", "repetitionsPerSeries", "levels",
			"isolationMin", "dxMin", "dxMinByMetric", "targetFrequencyHz", "perExercise", "rollDirection");
	private static final Set<String> CONFIG_FIELDS = Set.of("repetitionsPerSeries", "levels", "targetFrequencyHz");
	private static final Set<String> LEVEL_FIELDS = Set.of("Lmin", "Lmax", "thetaG1", "dTheta", "tHold1", "dTHold",
			"tMax1", "dTMax", "tMaxMin");
	/** depth and position are not calibrated; roll is absent from the settings saved before the rotation appeared */
	private static final Set<String> OPTIONAL_KINDS = Set.of("depth", "position", "roll");
	private static final Set<String> DX_FIELDS = Set.of("distance", "openness", "flexion", "depth", "position",
			"roll");

	/** Size limits */
	static final int MAX_REPETITIONS = 1000;
	static final int MAX_DEPTH = 8;
	static final int MAX_LEVEL = 100;

	private ExercisePayloads() {
	}

	/** Series report: required fields, consistency and absence of coordinates */
	public static void validateSeries(final JsonNode body) {
		requireObject(body, "payload.what.series");
		requireAllowed(body, 0);
		final String exerciseId = requiredString(body, "exerciseId");
		if (!EXERCISE_IDS.contains(exerciseId)) {
			throw bad("payload.unknownExercise", exerciseId);
		}
		requiredDate(body, "startedAt");
		final int attempts = requiredInt(body, "attempts", 0, 100_000);
		requiredInt(body, "successes", 0, attempts);
		requiredInt(body, "startLevel", 1, MAX_LEVEL);
		requiredInt(body, "endLevel", 1, MAX_LEVEL);
		final JsonNode reps = body.get("repetitions");
		if (reps != null && !reps.isNull()) {
			if (!reps.isArray()) {
				throw bad("payload.repetitionsArray");
			}
			if (reps.size() > MAX_REPETITIONS) {
				throw bad("payload.tooManyRepetitions");
			}
		}
	}

	/** Calibration: type and ranges of known metrics */
	public static void validateCalibration(final JsonNode body) {
		requireObject(body, "payload.what.calibration");
		requireAllowed(body, 0);
		final String kind = requiredString(body, "kind");
		if (!CALIBRATION_KINDS.contains(kind)) {
			throw bad("payload.unknownCalibrationKind", kind);
		}
		final JsonNode ranges = body.get("ranges");
		if (ranges == null || !ranges.isObject()) {
			throw bad("payload.fieldRequired", "ranges");
		}
		for (final String metric : ranges.propertyNames()) {
			if (!CONTROL_METRICS.contains(metric) && !ROLL_RANGES.contains(metric)) {
				throw bad("payload.unknownMetric", metric);
			}
			final JsonNode r = ranges.get(metric);
			if (r == null || !r.isObject() || !isFinite(r.get("xr")) || !isFinite(r.get("xg"))
					|| r.get("unavailable") == null || !r.get("unavailable").isBoolean()) {
				throw bad("payload.rangeFields", metric);
			}
		}
	}

	/** Exercise settings from the specialist: only known fields, values within the bounds of the model */
	public static void validateSettings(final JsonNode body) {
		requireObject(body, "payload.what.settings");
		requireOnly(body, SETTINGS_FIELDS);
		final JsonNode exercises = body.get("exercises");
		if (exercises == null || !exercises.isArray() || exercises.isEmpty()) {
			throw bad("payload.fieldRequired", "exercises");
		}
		final Set<String> seen = new HashSet<>();
		for (final JsonNode e : exercises) {
			if (!e.isString() || !EXERCISE_IDS.contains(e.asString()) || !seen.add(e.asString())) {
				throw bad("payload.unknownExercise", e.asString(""));
			}
		}
		validateConfig(body);
		// own values of an exercise replace the common ones
		if (body.has("perExercise")) {
			final JsonNode perExercise = requiredObject(body, "perExercise", EXERCISE_IDS);
			for (final String id : perExercise.propertyNames()) {
				validateConfig(requiredObject(perExercise, id, CONFIG_FIELDS));
			}
		}

		final JsonNode isolation = requiredObject(body, "isolationMin", Set.of("1", "2", "3", "4", "5"));
		for (int k = 1; k <= 5; k++) {
			requiredNumber(isolation, String.valueOf(k), 0, 1);
		}
		final JsonNode dxMin = requiredObject(body, "dxMin", DX_FIELDS);
		for (final String kind : DX_FIELDS) {
			if (dxMin.has(kind) || !OPTIONAL_KINDS.contains(kind)) {
				requiredNumber(dxMin, kind, 0.01, 3);
			}
		}
		if (body.has("rollDirection") && !ROLL_DIRECTIONS.contains(requiredString(body, "rollDirection"))) {
			throw bad("payload.unknownField", "rollDirection");
		}
		if (body.has("dxMinByMetric")) {
			final JsonNode byMetric = requiredObject(body, "dxMinByMetric", CONTROL_METRICS);
			for (final String metric : byMetric.propertyNames()) {
				requiredNumber(byMetric, metric, 0.01, 3);
			}
		}
	}

	/** Series length, pace and difficulty levels */
	private static void validateConfig(final JsonNode body) {
		requiredInt(body, "repetitionsPerSeries", 1, 100);
		requiredNumber(body, "targetFrequencyHz", 0.05, 2);

		final JsonNode levels = requiredObject(body, "levels", LEVEL_FIELDS);
		final int lMin = requiredInt(levels, "Lmin", 1, MAX_LEVEL);
		final int lMax = requiredInt(levels, "Lmax", lMin, MAX_LEVEL);
		// the goal threshold must stay above the starting position threshold θ_r with the hysteresis
		requiredNumber(levels, "thetaG1", 0.3, 1);
		requiredNumber(levels, "dTheta", 0, 0.5);
		final double tHold1 = requiredNumber(levels, "tHold1", 0, 10);
		final double dTHold = requiredNumber(levels, "dTHold", 0, 5);
		final double tMax1 = requiredNumber(levels, "tMax1", 1, 60);
		final double dTMax = requiredNumber(levels, "dTMax", 0, 10);
		final double tMaxMin = requiredNumber(levels, "tMaxMin", 1, tMax1);
		// at the highest level the hold time is the longest and the allowed time is the shortest
		if (tHold1 + (lMax - 1) * dTHold >= Math.max(tMaxMin, tMax1 - (lMax - 1) * dTMax)) {
			throw bad("payload.holdTooLong", String.valueOf(lMax));
		}
	}

	/** Calibration creation date (optional; without it — server time) */
	public static OffsetDateTime optionalDate(final JsonNode body, final String field) {
		final JsonNode v = body.get(field);
		return v == null || v.isNull() ? null : parseDate(v, field);
	}

	public static OffsetDateTime requiredDate(final JsonNode body, final String field) {
		final JsonNode v = body.get(field);
		if (v == null || v.isNull()) {
			throw bad("payload.fieldRequired", field);
		}
		return parseDate(v, field);
	}

	public static int requiredInt(final JsonNode body, final String field, final int min, final int max) {
		final JsonNode v = body.get(field);
		if (v == null || !v.isIntegralNumber()) {
			throw bad("payload.fieldInteger", field);
		}
		final int value = v.asInt();
		if (value < min || value > max) {
			throw bad("payload.fieldRange", field, String.valueOf(min), String.valueOf(max));
		}
		return value;
	}

	private static double requiredNumber(final JsonNode body, final String field, final double min,
			final double max) {
		final JsonNode v = body.get(field);
		if (!isFinite(v)) {
			throw bad("payload.fieldNumber", field);
		}
		final double value = v.asDouble();
		if (value < min || value > max) {
			throw bad("payload.fieldRange", field, String.valueOf(min), String.valueOf(max));
		}
		return value;
	}

	private static JsonNode requiredObject(final JsonNode body, final String field, final Set<String> known) {
		final JsonNode v = body.get(field);
		if (v == null || !v.isObject()) {
			throw bad("payload.fieldRequired", field);
		}
		requireOnly(v, known);
		return v;
	}

	private static void requireOnly(final JsonNode node, final Set<String> known) {
		for (final String name : node.propertyNames()) {
			if (!known.contains(name)) {
				throw bad("payload.unknownField", name);
			}
		}
	}

	public static String requiredString(final JsonNode body, final String field) {
		final JsonNode v = body.get(field);
		if (v == null || !v.isString() || v.asString().isBlank()) {
			throw bad("payload.fieldRequired", field);
		}
		return v.asString();
	}

	private static OffsetDateTime parseDate(final JsonNode v, final String field) {
		try {
			return OffsetDateTime.parse(v.asString());
		} catch (final DateTimeParseException e) {
			throw bad("payload.fieldDate", field);
		}
	}

	private static boolean isFinite(final JsonNode v) {
		return v != null && v.isNumber() && Double.isFinite(v.asDouble());
	}

	private static void requireObject(final JsonNode body, final String what) {
		if (body == null || !body.isObject()) {
			throw bad("payload.objectExpected", Messages.get(what));
		}
	}

	/** Recursively: no forbidden fields and no excessive nesting */
	private static void requireAllowed(final JsonNode node, final int depth) {
		if (depth > MAX_DEPTH) {
			throw bad("payload.tooDeep");
		}
		if (node.isObject()) {
			for (final String name : node.propertyNames()) {
				if (FORBIDDEN_FIELDS.contains(name)) {
					throw bad("payload.forbidden");
				}
				requireAllowed(node.get(name), depth + 1);
			}
		} else if (node.isArray()) {
			for (final JsonNode item : node) {
				requireAllowed(item, depth + 1);
			}
		}
	}

	/** 400 with a message in the request language (code from messages*.properties) */
	private static ResponseStatusException bad(final String code, final Object... args) {
		return new ResponseStatusException(HttpStatus.BAD_REQUEST, Messages.get(code, args));
	}

}
