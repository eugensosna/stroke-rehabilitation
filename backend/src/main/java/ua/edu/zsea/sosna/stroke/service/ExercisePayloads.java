package ua.edu.zsea.sosna.stroke.service;

import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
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
			"isolatedFinger", "arkanoid", "arkade2");

	/** Control metrics */
	public static final Set<String> CONTROL_METRICS = Set.of("d2", "d3", "d4", "d5", "O", "Phi1", "Phi2", "Phi3",
			"Phi4", "Phi5", "Z", "X");

	public static final Set<String> CALIBRATION_KINDS = Set.of("full", "short");

	/** Fields that may not appear in any report (landmark coordinates, frames) */
	static final Set<String> FORBIDDEN_FIELDS = Set.of("landmarks", "keypoints", "image", "images", "frame",
			"frames", "video");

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
			if (!CONTROL_METRICS.contains(metric)) {
				throw bad("payload.unknownMetric", metric);
			}
			final JsonNode r = ranges.get(metric);
			if (r == null || !r.isObject() || !isFinite(r.get("xr")) || !isFinite(r.get("xg"))
					|| r.get("unavailable") == null || !r.get("unavailable").isBoolean()) {
				throw bad("payload.rangeFields", metric);
			}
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
