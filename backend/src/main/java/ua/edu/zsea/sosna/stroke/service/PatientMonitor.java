package ua.edu.zsea.sosna.stroke.service;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;
import ua.edu.zsea.sosna.stroke.model.therapist.PatientAlert;
import ua.edu.zsea.sosna.stroke.model.therapist.PlanItem;
import ua.edu.zsea.sosna.stroke.model.therapist.PlanView;
import ua.edu.zsea.sosna.stroke.repos.ExerciseSeriesRepository.SeriesBrief;

/** Plan completion and alerts for the specialist — calculations without the database */
final class PatientMonitor {

	/** Days without training after which the specialist is alerted */
	static final int INACTIVE_DAYS = 3;
	/** Completed share of the plan below which the specialist is alerted */
	static final double PLAN_MIN_SHARE = 0.5;
	/** Drop of the success rate, percentage points, and the attempts needed in each week to judge about it */
	static final int SUCCESS_DROP_POINTS = 20;
	static final int SUCCESS_MIN_ATTEMPTS = 20;

	/** Control metrics of the exercises that need a calibration (table 2.1) */
	private static final Map<String, List<String>> METRICS = new LinkedHashMap<>();
	static {
		METRICS.put("pinch", List.of("d2"));
		METRICS.put("opposition", List.of("d2", "d3", "d4", "d5"));
		METRICS.put("openClose", List.of("O"));
		METRICS.put("isolatedFinger", List.of("Phi1", "Phi2", "Phi3", "Phi4", "Phi5"));
		METRICS.put("water", ExercisePayloads.ROLL_RANGES);
	}

	private PatientMonitor() {
	}

	record Completion(int planned, int done) {
	}

	/** Planned series of the days from {@code from} to {@code to}; extra series of one exercise do not replace another */
	static Completion completion(final List<PlanView> plans, final List<SeriesBrief> series, final LocalDate from,
			final LocalDate to, final ZoneId zone) {
		final Map<LocalDate, Map<String, Long>> byDay = series.stream()
				.collect(Collectors.groupingBy(s -> day(s.startedAt(), zone),
						Collectors.groupingBy(SeriesBrief::exerciseId, Collectors.counting())));
		int planned = 0;
		int done = 0;
		for (LocalDate d = from; !d.isAfter(to); d = d.plusDays(1)) {
			final LocalDate current = d;
			final PlanView plan = plans.stream().filter(p -> !p.date().isAfter(current)).reduce((a, b) -> b)
					.orElse(null);
			if (plan == null) {
				continue;
			}
			for (final PlanItem item : plan.items()) {
				planned += item.series();
				done += Math.min(item.series(),
						byDay.getOrDefault(d, Map.of()).getOrDefault(item.exerciseId(), 0L).intValue());
			}
		}
		return new Completion(planned, done);
	}

	/** Share of successful attempts, %; null — fewer than {@code minAttempts} attempts */
	static Double successRate(final List<SeriesBrief> series, final int minAttempts) {
		final int attempts = series.stream().mapToInt(SeriesBrief::attempts).sum();
		final int successes = series.stream().mapToInt(SeriesBrief::successes).sum();
		return attempts < Math.max(1, minAttempts) ? null : Math.round(1000.0 * successes / attempts) / 10.0;
	}

	/**
	 * @param since      when the patient granted access
	 * @param pastDays   completion of the plan on the previous days, without today
	 * @param exercises  assigned exercises; null — all
	 */
	static List<PatientAlert> alerts(final OffsetDateTime since, final OffsetDateTime lastSeriesAt,
			final Completion pastDays, final List<SeriesBrief> week, final List<SeriesBrief> previousWeek,
			final JsonNode calibration, final List<String> exercises, final LocalDate today, final ZoneId zone) {
		final List<PatientAlert> alerts = new ArrayList<>();
		final List<String> unavailable = METRICS.entrySet().stream()
				.filter(e -> calibration != null && (exercises == null || exercises.contains(e.getKey()))
						&& unavailable(e.getValue(), calibration.path("ranges")))
				.map(Map.Entry::getKey).toList();
		if (!unavailable.isEmpty()) {
			alerts.add(new PatientAlert(PatientAlert.Type.EXERCISE_UNAVAILABLE, unavailable, null));
		}
		final long idle = ChronoUnit.DAYS.between(day(lastSeriesAt != null ? lastSeriesAt : since, zone), today);
		if (idle >= INACTIVE_DAYS) {
			alerts.add(new PatientAlert(PatientAlert.Type.INACTIVE, List.of(), (int) idle));
		}
		if (pastDays.planned() > 0 && pastDays.done() < PLAN_MIN_SHARE * pastDays.planned()) {
			alerts.add(new PatientAlert(PatientAlert.Type.PLAN_MISSED, List.of(),
					100 * pastDays.done() / pastDays.planned()));
		}
		final Double now = successRate(week, SUCCESS_MIN_ATTEMPTS);
		final Double before = successRate(previousWeek, SUCCESS_MIN_ATTEMPTS);
		if (now != null && before != null && before - now >= SUCCESS_DROP_POINTS) {
			alerts.add(new PatientAlert(PatientAlert.Type.SUCCESS_DROP, List.of(), (int) Math.round(before - now)));
		}
		return alerts;
	}

	/** All ranges of the exercise are too small; the hands and directions of the rotation need not all be calibrated */
	private static boolean unavailable(final List<String> metrics, final JsonNode ranges) {
		final List<String> needed = metrics == ExercisePayloads.ROLL_RANGES ? metrics.stream().filter(ranges::has).toList()
				: metrics;
		return !needed.isEmpty()
				&& needed.stream().allMatch(m -> ranges.path(m).path("unavailable").asBoolean(false));
	}

	/**
	 * The availability flags for the current Δx_min: the specialist may have changed it after the calibration.
	 *
	 * @param settings settings of the patient; null — the flags of the calibration itself are kept
	 */
	static JsonNode applyMinRanges(final JsonNode calibration, final JsonNode settings) {
		if (calibration == null || settings == null) {
			return calibration;
		}
		final JsonNode ranges = calibration.path("ranges");
		for (final String metric : ranges.propertyNames()) {
			final boolean roll = ExercisePayloads.ROLL_RANGES.contains(metric);
			final String kind = roll ? "roll" : metric.startsWith("d") ? "distance" : metric.equals("O") ? "openness" : "flexion";
			final JsonNode own = settings.path("dxMinByMetric").path(roll ? "R" : metric);
			final JsonNode min = own.isNumber() ? own : settings.path("dxMin").path(kind);
			if (METRICS.values().stream().anyMatch(m -> m.contains(metric)) && min.isNumber()) {
				final ObjectNode range = (ObjectNode) ranges.get(metric);
				final double span = Math.abs(range.get("xg").asDouble() - range.get("xr").asDouble());
				// the rotation is compared in whole degrees, the same as in the client (calibration.ts)
				range.put("unavailable", roll
						? Math.round(Math.toDegrees(span)) < Math.round(Math.toDegrees(min.asDouble()))
						: span < min.asDouble());
			}
		}
		return calibration;
	}

	static LocalDate day(final OffsetDateTime time, final ZoneId zone) {
		return time.atZoneSameInstant(zone).toLocalDate();
	}

}
