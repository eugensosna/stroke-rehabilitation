package ua.edu.zsea.sosna.stroke.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.List;
import java.util.Optional;
import java.util.TreeSet;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Pageable;
import org.springframework.web.server.ResponseStatusException;

import tools.jackson.databind.json.JsonMapper;
import ua.edu.zsea.sosna.stroke.domain.ExerciseSeries;
import ua.edu.zsea.sosna.stroke.domain.GameStats;
import ua.edu.zsea.sosna.stroke.domain.User;
import ua.edu.zsea.sosna.stroke.model.profile.ProfileUpdateRequest;
import ua.edu.zsea.sosna.stroke.repos.ExerciseSeriesRepository;
import ua.edu.zsea.sosna.stroke.repos.GameStatsRepository;
import ua.edu.zsea.sosna.stroke.repos.UserRepository;

class ProfileServiceTest {

	private static final String EMAIL = "u@example.com";
	/** “Today” is 2026-11-14 (Saturday), 12:00 UTC */
	private static final Instant NOW = Instant.parse("2026-11-14T12:00:00Z");

	private final UserRepository users = mock(UserRepository.class);
	private final ExerciseSeriesRepository series = mock(ExerciseSeriesRepository.class);
	private final GameStatsRepository games = mock(GameStatsRepository.class);
	private ProfileService service;
	private User user;

	@BeforeEach
	void setUp() {
		service = new ProfileService(users, series, games, JsonMapper.builder().build());
		service.setClock(Clock.fixed(NOW, ZoneOffset.UTC));
		user = new User();
		user.setId(7L);
		user.setEmail(EMAIL);
		user.setName("old_nick");
		user.setFullName("Test User");
		when(users.findByEmail(EMAIL)).thenReturn(Optional.of(user));
		when(users.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));
		when(series.findByUserIdOrderByStartedAtDesc(eq(7L), any(Pageable.class))).thenReturn(List.of());
		when(games.findAllByUserIdOrderByStartDesc(7L)).thenReturn(List.of());
	}

	private static ExerciseSeries series(String exerciseId, String start, int attempts, int successes,
			Double activeMin) {
		var s = new ExerciseSeries();
		s.setExerciseId(exerciseId);
		s.setStartedAt(OffsetDateTime.parse(start));
		s.setSavedAt(OffsetDateTime.parse(start).plusMinutes(10));
		s.setAttempts(attempts);
		s.setSuccesses(successes);
		s.setReport(activeMin == null ? "{}" : "{\"activeDurationMin\":" + activeMin + "}");
		return s;
	}

	private static GameStats arcade(String start, double seconds) {
		var g = new GameStats();
		g.setGameName("arkade");
		g.setStart(OffsetDateTime.parse(start));
		g.setDuration(BigDecimal.valueOf(seconds));
		return g;
	}

	@Test
	void stats_newUser_returnsZeroFilledPeriodAndNullRates() {
		var stats = service.stats(EMAIL, "7d", "UTC");

		assertThat(stats.daily()).hasSize(7);
		assertThat(stats.from()).isEqualTo(LocalDate.parse("2026-11-08"));
		assertThat(stats.to()).isEqualTo(LocalDate.parse("2026-11-14"));
		assertThat(stats.daily()).allMatch(d -> d.sessions() == 0 && d.playTimeMin() == 0);
		assertThat(stats.totals().sessions()).isZero();
		assertThat(stats.totals().successRatePct()).isNull();
		assertThat(stats.weekday()).hasSize(7);
		assertThat(stats.byGame()).isEmpty();
	}

	@Test
	void stats_aggregatesExercisesAndArcadeGames() {
		when(series.findByUserIdOrderByStartedAtDesc(eq(7L), any(Pageable.class))).thenReturn(List.of(
				series("keypad", "2026-11-14T09:00:00Z", 10, 8, 6.5), // today
				series("pinch", "2026-11-13T09:00:00Z", 10, 5, null), // yesterday, 10 min by save time
				series("keypad", "2026-10-01T09:00:00Z", 4, 4, 3.0))); // outside 30 days
		when(games.findAllByUserIdOrderByStartDesc(7L)).thenReturn(List.of(arcade("2026-11-12T18:00:00Z", 300)));

		var stats = service.stats(EMAIL, "30d", "UTC");

		// for all time
		assertThat(stats.totals().sessions()).isEqualTo(4);
		assertThat(stats.totals().playTimeMin()).isEqualTo(24.5); // 6,5 + 10 + 3 + 5
		assertThat(stats.totals().attempts()).isEqualTo(24);
		assertThat(stats.totals().successRatePct()).isEqualTo(70.8); // 17 / 24
		assertThat(stats.totals().currentStreakDays()).isEqualTo(3); // 12, 13, 14 November
		assertThat(stats.totals().longestStreakDays()).isEqualTo(3);
		assertThat(stats.totals().activeDays()).isEqualTo(4);
		// for 30 days
		assertThat(stats.daily()).hasSize(30);
		assertThat(stats.summary().sessions()).isEqualTo(3);
		assertThat(stats.summary().playTimeMin()).isEqualTo(21.5);
		assertThat(stats.summary().successRatePct()).isEqualTo(65.0); // 13 / 20
		var today = stats.daily().get(29);
		assertThat(today.date()).isEqualTo(LocalDate.parse("2026-11-14"));
		assertThat(today.sessions()).isEqualTo(1);
		assertThat(today.playTimeMin()).isEqualTo(6.5);
		// Saturday is the 6th day of the week
		assertThat(stats.weekday().get(5).sessions()).isEqualTo(1);
		assertThat(stats.byGame()).extracting(g -> g.kind() + ":" + g.gameId())
				.containsExactlyInAnyOrder("exercise:keypad", "exercise:pinch", "arcade:arkade");
		assertThat(stats.byGame()).filteredOn(g -> g.kind().equals("arcade")).first()
				.satisfies(g -> assertThat(g.successRatePct()).isNull());
	}

	@Test
	void stats_allPeriodStartsAtFirstActivity_andUsesTimezone() {
		// 23:30 UTC on 13 November is already 14 November in Kyiv
		when(series.findByUserIdOrderByStartedAtDesc(eq(7L), any(Pageable.class)))
				.thenReturn(List.of(series("keypad", "2026-11-13T23:30:00Z", 1, 1, 1.0)));

		var utc = service.stats(EMAIL, "all", "UTC");
		var kyiv = service.stats(EMAIL, "all", "Europe/Kyiv");

		assertThat(utc.from()).isEqualTo(LocalDate.parse("2026-11-13"));
		assertThat(utc.daily()).hasSize(2);
		assertThat(kyiv.from()).isEqualTo(LocalDate.parse("2026-11-14"));
		assertThat(kyiv.daily()).hasSize(1);
	}

	@Test
	void stats_rejectsUnknownPeriodAndTimezone() {
		assertThatThrownBy(() -> service.stats(EMAIL, "90d", "UTC")).isInstanceOf(ResponseStatusException.class);
		assertThatThrownBy(() -> service.stats(EMAIL, "7d", "Mars/Base")).isInstanceOf(ResponseStatusException.class);
	}

	@Test
	void streaks_currentSurvivesUntilEndOfNextDay() {
		var today = LocalDate.parse("2026-11-14");
		var dates = new TreeSet<>(List.of(LocalDate.parse("2026-11-01"), LocalDate.parse("2026-11-02"),
				LocalDate.parse("2026-11-03"), LocalDate.parse("2026-11-04"), LocalDate.parse("2026-11-12"),
				LocalDate.parse("2026-11-13")));

		assertThat(ProfileService.streaks(dates, today)).containsExactly(2, 4);
		assertThat(ProfileService.streaks(dates, today.plusDays(1))).containsExactly(0, 4);
		assertThat(ProfileService.streaks(new TreeSet<>(), today)).containsExactly(0, 0);
	}

	@Test
	void rank_growsWithPlayTime() {
		assertThat(ProfileService.rank(0)).satisfies(r -> {
			assertThat(r.level()).isEqualTo(1);
			assertThat(r.nextLevelMin()).isEqualTo(60);
			assertThat(r.progressPct()).isZero();
		});
		assertThat(ProfileService.rank(180).level()).isEqualTo(2);
		assertThat(ProfileService.rank(180).progressPct()).isEqualTo(50); // 60 → 300
		assertThat(ProfileService.rank(10_000).nextLevelMin()).isNull();
		assertThat(ProfileService.rank(10_000).progressPct()).isEqualTo(100);
	}

	@Test
	void updateProfile_trimsAndClearsFields() {
		user.setBio("old bio");
		var result = service.updateProfile(EMAIL, new ProfileUpdateRequest("  New Nick ", " Full Name ", "  ", "preset:fox"));

		assertThat(result.name()).isEqualTo("New Nick");
		assertThat(result.fullName()).isEqualTo("Full Name");
		assertThat(result.bio()).isNull();
		assertThat(result.avatar()).isEqualTo("preset:fox");
		assertThat(result.rank().level()).isEqualTo(1);
	}

	@Test
	void updateProfile_nullFieldsAreUnchanged() {
		user.setBio("keep");
		var result = service.updateProfile(EMAIL, new ProfileUpdateRequest(null, null, null, null));
		assertThat(result.name()).isEqualTo("old_nick");
		assertThat(result.bio()).isEqualTo("keep");
	}

	@Test
	void updateProfile_takenNicknameIsConflict() {
		when(users.existsByNameIgnoreCase("taken")).thenReturn(true);
		assertThatThrownBy(() -> service.updateProfile(EMAIL, new ProfileUpdateRequest("taken", null, null, null)))
				.isInstanceOfSatisfying(ResponseStatusException.class,
						e -> assertThat(e.getStatusCode().value()).isEqualTo(409));
		// own nickname in a different case — allowed
		service.updateProfile(EMAIL, new ProfileUpdateRequest("OLD_NICK", null, null, null));
	}

	@Test
	void validateAvatar_acceptsRealImagesOnly() {
		byte[] png = { (byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0 };
		String pngUrl = "data:image/png;base64," + Base64.getEncoder().encodeToString(png);

		assertThat(ProfileService.validateAvatar(pngUrl)).isEqualTo(pngUrl);
		assertThat(ProfileService.validateAvatar("")).isNull();
		assertThat(ProfileService.validateAvatar("preset:owl")).isEqualTo("preset:owl");
		// PNG labelled as JPEG
		assertThatThrownBy(() -> ProfileService.validateAvatar(pngUrl.replace("image/png", "image/jpeg")))
				.isInstanceOf(ResponseStatusException.class);
		assertThatThrownBy(() -> ProfileService.validateAvatar("preset:dragon")).isInstanceOf(ResponseStatusException.class);
		assertThatThrownBy(() -> ProfileService.validateAvatar("data:image/svg+xml;base64,PHN2Zz4="))
				.isInstanceOf(ResponseStatusException.class);
		assertThatThrownBy(() -> ProfileService.validateAvatar("https://example.com/a.png"))
				.isInstanceOf(ResponseStatusException.class);
	}
}
