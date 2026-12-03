package ua.edu.zsea.sosna.stroke.service;

import java.time.Clock;
import java.time.DateTimeException;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import ua.edu.zsea.sosna.stroke.domain.ExerciseSeries;
import ua.edu.zsea.sosna.stroke.domain.GameStats;
import ua.edu.zsea.sosna.stroke.domain.User;
import ua.edu.zsea.sosna.stroke.model.profile.ProfileResponse;
import ua.edu.zsea.sosna.stroke.model.profile.ProfileUpdateRequest;
import ua.edu.zsea.sosna.stroke.model.profile.StatsResponse;
import ua.edu.zsea.sosna.stroke.repos.ExerciseSeriesRepository;
import ua.edu.zsea.sosna.stroke.repos.GameStatsRepository;
import ua.edu.zsea.sosna.stroke.repos.UserRepository;
import ua.edu.zsea.sosna.stroke.util.Messages;
import ua.edu.zsea.sosna.stroke.util.NotFoundException;

/**
 * User profile and aggregated training statistics. A session is a game exercise series (exercise_series) or
 * an arcade game session (game_stats). Contract — docs/api-profile.md.
 */
@Slf4j
@Service
@Transactional(readOnly = true)
@RequiredArgsConstructor
public class ProfileService {

	/** Set of preset avatars (ids match the frontend) */
	public static final Set<String> AVATAR_PRESETS = Set.of("fox", "owl", "cat", "bear", "panda", "rabbit", "turtle",
			"lion");

	private static final Pattern DATA_URL = Pattern.compile("^data:(image/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$");

	/**
	 * Status levels by total training time: threshold, min. Names — rank.title.1 … rank.title.6 in
	 * messages*.properties (in the request language)
	 */
	private static final int[] RANK_MIN = { 0, 60, 300, 900, 1800, 3600 };

	private final UserRepository userRepository;
	private final ExerciseSeriesRepository seriesRepository;
	private final GameStatsRepository gameStatsRepository;
	private final ObjectMapper objectMapper;

	private Clock clock = Clock.systemUTC();

	/** For tests */
	void setClock(Clock clock) {
		this.clock = clock;
	}

	public enum Period {
		DAYS_7("7d", 7), DAYS_30("30d", 30), ALL("all", 0);

		final String code;
		final int days;

		Period(String code, int days) {
			this.code = code;
			this.days = days;
		}

		public static Period parse(String code) {
			for (Period p : values()) {
				if (p.code.equalsIgnoreCase(code)) {
					return p;
				}
			}
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, Messages.get("error.profile.period"));
		}
	}

	/** One session reduced to a common shape */
	record Session(String gameId, String kind, Instant start, double minutes, int attempts, int successes) {
	}

	// ───────────────────────── profile ─────────────────────────

	public ProfileResponse getProfile(String email) {
		User user = user(email);
		return toResponse(user, totalMinutes(sessions(user.getId())));
	}

	@Transactional
	public ProfileResponse updateProfile(String email, ProfileUpdateRequest request) {
		User user = user(email);
		if (request.name() != null) {
			String name = request.name().trim();
			if (name.length() < ProfileUpdateRequest.NAME_MIN) {
				throw new ResponseStatusException(HttpStatus.BAD_REQUEST, Messages.get("error.profile.nameLength", String.valueOf(ProfileUpdateRequest.NAME_MIN), String.valueOf(ProfileUpdateRequest.NAME_MAX)));
			}
			if (!name.equalsIgnoreCase(user.getName()) && userRepository.existsByNameIgnoreCase(name)) {
				throw new ResponseStatusException(HttpStatus.CONFLICT, Messages.get("error.profile.nameTaken"));
			}
			user.setName(name);
		}
		if (request.fullName() != null) {
			String fullName = request.fullName().trim();
			if (fullName.length() < 2) {
				throw new ResponseStatusException(HttpStatus.BAD_REQUEST, Messages.get("error.profile.fullNameLength", "2", "100"));
			}
			user.setFullName(fullName);
		}
		if (request.bio() != null) {
			String bio = request.bio().trim();
			user.setBio(bio.isEmpty() ? null : bio);
		}
		if (request.avatar() != null) {
			user.setAvatar(validateAvatar(request.avatar().trim()));
		}
		User saved = userRepository.save(user);
		return toResponse(saved, totalMinutes(sessions(saved.getId())));
	}

	/**
	 * Avatar: "preset:{id}" from the set, or a PNG/JPEG/WebP data URL whose content really is an image of that type.
	 * An empty string — remove the avatar.
	 */
	static String validateAvatar(String avatar) {
		if (avatar.isEmpty()) {
			return null;
		}
		if (avatar.startsWith("preset:")) {
			if (!AVATAR_PRESETS.contains(avatar.substring("preset:".length()))) {
				throw new ResponseStatusException(HttpStatus.BAD_REQUEST, Messages.get("error.avatar.unknown"));
			}
			return avatar;
		}
		if (avatar.length() > ProfileUpdateRequest.AVATAR_MAX) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, Messages.get("error.avatar.tooLarge"));
		}
		Matcher m = DATA_URL.matcher(avatar);
		if (!m.matches()) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, Messages.get("error.avatar.type"));
		}
		byte[] bytes;
		try {
			bytes = Base64.getDecoder().decode(m.group(2));
		} catch (IllegalArgumentException e) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, Messages.get("error.avatar.corrupted"));
		}
		if (!hasImageSignature(m.group(1), bytes)) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, Messages.get("error.avatar.mismatch"));
		}
		return avatar;
	}

	private static boolean hasImageSignature(String mime, byte[] b) {
		return switch (mime) {
		case "image/png" -> b.length > 8 && (b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G';
		case "image/jpeg" -> b.length > 3 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8;
		case "image/webp" -> b.length > 12 && b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F' && b[8] == 'W'
				&& b[9] == 'E' && b[10] == 'B' && b[11] == 'P';
		default -> false;
		};
	}

	private ProfileResponse toResponse(User user, double playTimeMin) {
		return new ProfileResponse(user.getId(), user.getEmail(), user.getName(), user.getFullName(), user.getBio(),
				user.getAvatar(), user.getAuthProvider() == null ? null : user.getAuthProvider().name(), user.isPasswordSet(),
				user.getRole() == null ? null : user.getRole().name(), user.getDateCreated(), rank(playTimeMin));
	}

	static ProfileResponse.Rank rank(double playTimeMin) {
		int i = 0;
		while (i + 1 < RANK_MIN.length && playTimeMin >= RANK_MIN[i + 1]) {
			i++;
		}
		Integer next = i + 1 < RANK_MIN.length ? RANK_MIN[i + 1] : null;
		int progress = next == null ? 100
				: (int) Math.floor((playTimeMin - RANK_MIN[i]) * 100 / (next - RANK_MIN[i]));
		return new ProfileResponse.Rank(i + 1, Messages.get("rank.title." + (i + 1)), round1(playTimeMin), next, Math.max(0, Math.min(100, progress)));
	}

	// ───────────────────────── statistics ─────────────────────────

	public StatsResponse stats(String email, String periodCode, String timezone) {
		Period period = Period.parse(periodCode == null ? "30d" : periodCode);
		ZoneId zone = zone(timezone);
		List<Session> all = sessions(user(email).getId());
		LocalDate today = LocalDate.now(clock.withZone(zone));

		// ── for all time
		TreeSet<LocalDate> activeDates = new TreeSet<>();
		int attempts = 0;
		int successes = 0;
		for (Session s : all) {
			activeDates.add(dateOf(s, zone));
			attempts += s.attempts();
			successes += s.successes();
		}
		int[] streaks = streaks(activeDates, today);
		var totals = new StatsResponse.Totals(round1(totalMinutes(all)), all.size(), activeDates.size(), streaks[0],
				streaks[1], attempts, successes, rate(successes, attempts));

		// ── for the period
		LocalDate from = switch (period) {
		case ALL -> activeDates.isEmpty() ? today : activeDates.first();
		default -> today.minusDays(period.days - 1L);
		};
		Map<LocalDate, double[]> days = new LinkedHashMap<>(); // sessions, minutes, attempts, successes
		for (LocalDate d = from; !d.isAfter(today); d = d.plusDays(1)) {
			days.put(d, new double[4]);
		}
		int[] weekday = new int[7];
		Map<String, double[]> games = new LinkedHashMap<>(); // sessions, minutes, attempts, successes
		Map<String, String> gameKind = new LinkedHashMap<>();
		for (Session s : all) {
			double[] day = days.get(dateOf(s, zone));
			if (day == null) {
				continue;
			}
			add(day, s);
			weekday[dateOf(s, zone).getDayOfWeek().getValue() - 1]++;
			String key = s.kind() + ":" + s.gameId();
			add(games.computeIfAbsent(key, k -> new double[4]), s);
			gameKind.put(key, s.kind());
		}

		List<StatsResponse.Day> daily = new ArrayList<>(days.size());
		double pMin = 0;
		int pSessions = 0;
		int pAttempts = 0;
		int pSuccesses = 0;
		int pActive = 0;
		for (var e : days.entrySet()) {
			double[] v = e.getValue();
			daily.add(new StatsResponse.Day(e.getKey(), (int) v[0], round1(v[1]), (int) v[2], (int) v[3]));
			pSessions += (int) v[0];
			pMin += v[1];
			pAttempts += (int) v[2];
			pSuccesses += (int) v[3];
			if (v[0] > 0) {
				pActive++;
			}
		}
		var summary = new StatsResponse.Summary(round1(pMin), pSessions, pActive, pAttempts, pSuccesses,
				rate(pSuccesses, pAttempts));

		List<StatsResponse.Weekday> byWeekday = new ArrayList<>(7);
		for (int i = 0; i < 7; i++) {
			byWeekday.add(new StatsResponse.Weekday(i + 1, weekday[i]));
		}

		List<StatsResponse.Game> byGame = games.entrySet().stream().map(e -> {
			double[] v = e.getValue();
			String gameId = e.getKey().substring(e.getKey().indexOf(':') + 1);
			return new StatsResponse.Game(gameId, gameKind.get(e.getKey()), (int) v[0], round1(v[1]), (int) v[2],
					(int) v[3], rate((int) v[3], (int) v[2]));
		}).sorted(Comparator.comparingInt(StatsResponse.Game::sessions).reversed()).toList();

		return new StatsResponse(period.code, zone.getId(), from, today, totals, summary, daily, byWeekday, byGame);
	}

	/**
	 * Current and longest streaks of consecutive days. The current one is not broken if there was no training today yet
	 * but there was training yesterday.
	 *
	 * @return [current, longest]
	 */
	static int[] streaks(TreeSet<LocalDate> dates, LocalDate today) {
		int longest = 0;
		int run = 0;
		LocalDate prev = null;
		for (LocalDate d : dates) {
			run = prev != null && ChronoUnit.DAYS.between(prev, d) == 1 ? run + 1 : 1;
			longest = Math.max(longest, run);
			prev = d;
		}
		int current = 0;
		LocalDate d = dates.contains(today) ? today : today.minusDays(1);
		while (dates.contains(d)) {
			current++;
			d = d.minusDays(1);
		}
		return new int[] { current, longest };
	}

	// ───────────────────────── data ─────────────────────────

	List<Session> sessions(Long userId) {
		List<Session> result = new ArrayList<>();
		for (ExerciseSeries s : seriesRepository.findByUserIdOrderByStartedAtDesc(userId, Pageable.unpaged())) {
			result.add(new Session(s.getExerciseId(), "exercise", s.getStartedAt().toInstant(), seriesMinutes(s),
					nz(s.getAttempts()), nz(s.getSuccesses())));
		}
		for (GameStats g : gameStatsRepository.findAllByUserIdOrderByStartDesc(userId)) {
			if (g.getStart() == null) {
				continue;
			}
			double minutes = g.getDuration() == null ? 0 : g.getDuration().doubleValue() / 60.0;
			result.add(new Session(g.getGameName(), "arcade", g.getStart().toInstant(), minutes, 0, 0));
		}
		return result;
	}

	/** Active time of the series from the report (activeDurationMin), otherwise — from the start until saving */
	private double seriesMinutes(ExerciseSeries s) {
		try {
			JsonNode active = objectMapper.readTree(s.getReport()).get("activeDurationMin");
			if (active != null && active.isNumber()) {
				return Math.max(0, active.asDouble());
			}
		} catch (RuntimeException e) {
			log.warn("series {}: cannot read activeDurationMin: {}", s.getId(), e.getMessage());
		}
		return Math.max(0, Duration.between(s.getStartedAt(), s.getSavedAt()).toSeconds() / 60.0);
	}

	private User user(String email) {
		return userRepository.findByEmail(email).orElseThrow(() -> new NotFoundException(Messages.get("error.notFound.user")));
	}

	static ZoneId zone(String timezone) {
		if (timezone == null || timezone.isBlank()) {
			return ZoneOffset.UTC;
		}
		try {
			return ZoneId.of(timezone);
		} catch (DateTimeException e) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, Messages.get("error.profile.timezone"));
		}
	}

	private static LocalDate dateOf(Session s, ZoneId zone) {
		return LocalDate.ofInstant(s.start(), zone);
	}

	private static void add(double[] acc, Session s) {
		acc[0]++;
		acc[1] += s.minutes();
		acc[2] += s.attempts();
		acc[3] += s.successes();
	}

	private static double totalMinutes(List<Session> sessions) {
		return sessions.stream().mapToDouble(Session::minutes).sum();
	}

	private static Double rate(int successes, int attempts) {
		return attempts > 0 ? round1(successes * 100.0 / attempts) : null;
	}

	private static double round1(double v) {
		return Math.round(v * 10) / 10.0;
	}

	private static int nz(Integer v) {
		return v == null ? 0 : v;
	}
}
