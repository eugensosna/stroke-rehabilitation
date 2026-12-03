package ua.edu.zsea.sosna.stroke.model.therapist;

import java.time.OffsetDateTime;
import java.util.List;

import tools.jackson.databind.JsonNode;

/**
 * Patient in the specialist's list. Contract — docs/api-exercise.md.
 *
 * @param lastSeriesAt         start of the latest series; null — no series yet
 * @param sessionsLast7Days    number of days with training among the last 7 days
 * @param plannedLast7Days     series planned for the last 7 days, today included
 * @param plannedDoneLast7Days how many of the planned series have been completed
 * @param successRatePct       share of successful attempts for the last 7 days, %; null — no attempts
 * @param calibration          latest calibration; null — there has been none
 */
public record PatientSummary(Long id, String fullName, String email, OffsetDateTime assignedAt,
		OffsetDateTime lastSeriesAt, int sessionsLast7Days, int seriesLast7Days, int plannedLast7Days,
		int plannedDoneLast7Days, Double successRatePct, JsonNode calibration, List<PatientAlert> alerts) {
}
