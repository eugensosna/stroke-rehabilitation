package ua.edu.zsea.sosna.stroke.model.profile;

import java.time.LocalDate;
import java.util.List;

/**
 * Aggregated statistics (GET /api/user/stats). A session is a game exercise series or an arcade game session.
 * Contract — docs/api-profile.md.
 *
 * @param totals  for all time (KPI cards)
 * @param summary for the selected period
 * @param daily   every day of the period, without gaps (days without training are zeros)
 * @param weekday sessions of the period by weekday, 1 — Monday … 7 — Sunday
 */
public record StatsResponse(String period, String timezone, LocalDate from, LocalDate to, Totals totals,
		Summary summary, List<Day> daily, List<Weekday> weekday, List<Game> byGame) {

	/**
	 * @param successRatePct share of successful attempts, % (null — no attempts yet)
	 */
	public record Totals(double playTimeMin, int sessions, int activeDays, int currentStreakDays,
			int longestStreakDays, int attempts, int successes, Double successRatePct) {
	}

	public record Summary(double playTimeMin, int sessions, int activeDays, int attempts, int successes,
			Double successRatePct) {
	}

	public record Day(LocalDate date, int sessions, double playTimeMin, int attempts, int successes) {
	}

	public record Weekday(int weekday, int sessions) {
	}

	/**
	 * @param kind "exercise" — game exercise (has attempts and successes), "arcade" — arcade game
	 */
	public record Game(String gameId, String kind, int sessions, double playTimeMin, int attempts, int successes,
			Double successRatePct) {
	}
}
