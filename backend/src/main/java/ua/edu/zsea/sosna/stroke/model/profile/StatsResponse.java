package ua.edu.zsea.sosna.stroke.model.profile;

import java.time.LocalDate;
import java.util.List;

/**
 * Агрегована статистика (GET /api/user/stats). Сесія — серія ігрової вправи або сеанс аркадної гри.
 * Контракт — docs/api-profile.md.
 *
 * @param totals  за весь час (KPI-картки)
 * @param summary за обраний період
 * @param daily   кожен день періоду, без пропусків (дні без занять — нулі)
 * @param weekday сесії періоду за днями тижня, 1 — понеділок … 7 — неділя
 */
public record StatsResponse(String period, String timezone, LocalDate from, LocalDate to, Totals totals,
		Summary summary, List<Day> daily, List<Weekday> weekday, List<Game> byGame) {

	/**
	 * @param successRatePct частка успішних спроб, % (null — спроб ще не було)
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
	 * @param kind "exercise" — ігрова вправа (є спроби й успіхи), "arcade" — аркадна гра
	 */
	public record Game(String gameId, String kind, int sessions, double playTimeMin, int attempts, int successes,
			Double successRatePct) {
	}
}
