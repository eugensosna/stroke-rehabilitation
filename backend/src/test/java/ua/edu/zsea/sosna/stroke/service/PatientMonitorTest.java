package ua.edu.zsea.sosna.stroke.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;

import org.junit.jupiter.api.Test;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import ua.edu.zsea.sosna.stroke.model.therapist.PatientAlert;
import ua.edu.zsea.sosna.stroke.model.therapist.PatientAlert.Type;
import ua.edu.zsea.sosna.stroke.model.therapist.PlanItem;
import ua.edu.zsea.sosna.stroke.model.therapist.PlanView;
import ua.edu.zsea.sosna.stroke.repos.ExerciseSeriesRepository.SeriesBrief;
import ua.edu.zsea.sosna.stroke.service.PatientMonitor.Completion;

class PatientMonitorTest {

	private static final ZoneId KYIV = ZoneId.of("Europe/Kyiv");
	private static final LocalDate TODAY = LocalDate.of(2026, 12, 3);

	private static SeriesBrief series(final String exercise, final String time, final int attempts,
			final int successes) {
		return new SeriesBrief(1L, exercise, OffsetDateTime.parse(time), attempts, successes);
	}

	private static List<PatientAlert> alerts(final String last, final Completion past, final List<SeriesBrief> week,
			final List<SeriesBrief> previous) {
		return PatientMonitor.alerts(OffsetDateTime.parse("2026-11-01T10:00:00Z"),
				last == null ? null : OffsetDateTime.parse(last), past, week, previous, null, null, TODAY, KYIV);
	}

	@Test
	void completionCountsEachExerciseAndDaySeparately() {
		final List<PlanView> plans = List.of(
				new PlanView(LocalDate.of(2026, 11, 20), List.of(new PlanItem("pinch", 1), new PlanItem("openClose", 2))),
				new PlanView(LocalDate.of(2026, 12, 2), List.of(new PlanItem("pinch", 3))));
		final List<SeriesBrief> done = List.of(
				// 1 December in Kyiv: three of pinch count as one
				series("pinch", "2026-11-30T22:30:00Z", 10, 5), series("pinch", "2026-12-01T10:00:00Z", 10, 5),
				series("pinch", "2026-12-01T11:00:00Z", 10, 5), series("openClose", "2026-12-01T12:00:00Z", 10, 5),
				// 2 December: not in the plan any more
				series("openClose", "2026-12-02T12:00:00Z", 10, 5), series("pinch", "2026-12-02T12:00:00Z", 10, 5));
		final Completion c = PatientMonitor.completion(plans, done, LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 2),
				KYIV);
		assertThat(c).isEqualTo(new Completion(6, 3));
		assertThat(PatientMonitor.completion(List.of(), done, TODAY.minusDays(6), TODAY, KYIV))
				.isEqualTo(new Completion(0, 0));
	}

	@Test
	void alertsAboutInactivityAndMissedPlan() {
		final Completion none = new Completion(0, 0);
		assertThat(alerts("2026-12-01T10:00:00Z", none, List.of(), List.of())).isEmpty();
		assertThat(alerts("2026-11-30T10:00:00Z", none, List.of(), List.of()))
				.containsExactly(new PatientAlert(Type.INACTIVE, List.of(), 3));
		// never trained — counted from the day access was granted
		assertThat(alerts(null, none, List.of(), List.of())).extracting(PatientAlert::value).containsExactly(32);
		assertThat(alerts("2026-12-02T10:00:00Z", new Completion(10, 5), List.of(), List.of())).isEmpty();
		assertThat(alerts("2026-12-02T10:00:00Z", new Completion(10, 4), List.of(), List.of()))
				.containsExactly(new PatientAlert(Type.PLAN_MISSED, List.of(), 40));
	}

	@Test
	void successDropNeedsEnoughAttempts() {
		final String now = "2026-12-02T10:00:00Z";
		final String before = "2026-11-24T10:00:00Z";
		final Completion none = new Completion(0, 0);
		assertThat(alerts(now, none, List.of(series("pinch", now, 20, 10)), List.of(series("pinch", before, 20, 14))))
				.containsExactly(new PatientAlert(Type.SUCCESS_DROP, List.of(), 20));
		assertThat(alerts(now, none, List.of(series("pinch", now, 20, 11)), List.of(series("pinch", before, 20, 14))))
				.isEmpty();
		assertThat(alerts(now, none, List.of(series("pinch", now, 5, 0)), List.of(series("pinch", before, 20, 20))))
				.isEmpty();
	}

	@Test
	void rotationIsUnavailableWhenEveryCalibratedHandIsTooWeak() {
		final JsonMapper mapper = JsonMapper.builder().build();
		final String settings = "{\"dxMin\":{\"distance\":0.15,\"roll\":0.35}}";
		// 20° is enough although it is a little less than 0.35 rad
		for (final Object[] c : new Object[][] { { "{}", false },
				{ "{\"R_left_inward\":{\"xr\":0.1,\"xg\":0.3,\"unavailable\":false}}", true },
				{ "{\"R_left_inward\":{\"xr\":0,\"xg\":0.349,\"unavailable\":true}}", false },
				{ "{\"R_left_inward\":{\"xr\":0,\"xg\":0.2,\"unavailable\":true},"
						+ "\"R_right_inward\":{\"xr\":0,\"xg\":0.9,\"unavailable\":false}}", false } }) {
			final JsonNode calibration = PatientMonitor.applyMinRanges(mapper.readTree("{\"ranges\":" + c[0] + "}"),
					mapper.readTree(settings));
			final List<PatientAlert> alerts = PatientMonitor.alerts(OffsetDateTime.parse("2026-12-02T10:00:00Z"), null,
					new Completion(0, 0), List.of(), List.of(), calibration, null, TODAY, KYIV);
			assertThat(alerts).as("%s", c[0]).hasSize((boolean) c[1] ? 1 : 0);
		}
		// settings saved before the rotation appeared keep the flag of the calibration
		final JsonNode old = PatientMonitor.applyMinRanges(
				mapper.readTree("{\"ranges\":{\"R_left_inward\":{\"xr\":0,\"xg\":0.2,\"unavailable\":true}}}"),
				mapper.readTree("{\"dxMin\":{\"distance\":0.15}}"));
		assertThat(old.path("ranges").path("R_left_inward").path("unavailable").asBoolean()).isTrue();
	}

}
