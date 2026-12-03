package ua.edu.zsea.sosna.stroke.service.privacy;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.json.JsonParser;
import org.springframework.boot.json.JsonParserFactory;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.web.client.RestClient;

import ua.edu.zsea.sosna.stroke.StrokeApplication;
import ua.edu.zsea.sosna.stroke.repos.GameStatsRepository;
import ua.edu.zsea.sosna.stroke.repos.UserRepository;
import ua.edu.zsea.sosna.stroke.repos.accessTokenRepository;

/** End-to-end GDPR scenario: consent, export, deletion request, retention periods. */
@SpringBootTest(classes = StrokeApplication.class, webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class PrivacyFlowIT {

	private static final String SESSION_JSON = """
			{"gameName":"arkade","start":"2026-10-07T10:00:00Z","durationMs":61500,
			 "motions":[{"startOffsetMs":100,"durationMs":500,"startX":0.1,"startY":0.5,"endX":0.4,"endY":0.9}]}
			""";

	@LocalServerPort
	private int port;

	@Autowired
	private UserRepository userRepository;
	@Autowired
	private GameStatsRepository gameStatsRepository;
	@Autowired
	private accessTokenRepository tokenRepository;
	@Autowired
	private RetentionService retentionService;

	private final JsonParser json = JsonParserFactory.getJsonParser();
	private RestClient client;

	private record Result(int status, byte[] body) {
		String text() {
			return new String(body, StandardCharsets.UTF_8);
		}
	}

	@BeforeEach
	void setUp() {
		client = RestClient.builder().baseUrl("http://localhost:" + port + "/api")
				.defaultStatusHandler(HttpStatusCode::isError, (req, res) -> {
				}).build();
	}

	@AfterEach
	void resetClock() {
		retentionService.setClock(Clock.systemUTC());
	}

	private Result call(HttpMethod method, String path, String body, String token) {
		var spec = client.method(method).uri(path);
		if (body != null) {
			spec = spec.contentType(MediaType.APPLICATION_JSON).body(body);
		}
		if (token != null) {
			spec = spec.header("Authorization", "Bearer " + token);
		}
		return spec.exchange((req, res) -> new Result(res.getStatusCode().value(), res.getBody().readAllBytes()));
	}

	private Map<String, Object> register(String email) {
		Result r = call(HttpMethod.POST, "/auth/register",
				"{\"fullname\":\"Privacy Patient\",\"email\":\"" + email
						+ "\",\"password\":\"secret123\",\"acceptPrivacy\":true}",
				null);
		assertThat(r.status()).isEqualTo(200);
		return json.parseMap(r.text());
	}

	@Test
	void registrationRecordsConsentAndStoresOnlyTokenHash() {
		Map<String, Object> tokens = register("privacy-consent@example.com");
		var user = userRepository.findByEmail("privacy-consent@example.com").orElseThrow();
		assertThat(user.getPrivacyAcceptedAt()).isNotNull();
		assertThat(user.getPrivacyPolicyVersion()).isEqualTo("1.0");
		assertThat(user.getLastLoginAt()).isNotNull();

		String refresh = (String) tokens.get("refreshToken");
		assertThat(tokenRepository.findAll()).allSatisfy(t -> {
			assertThat(t.getToken()).isNull();
			assertThat(t.getRefreshToken()).isNotEqualTo(refresh).hasSize(64);
		});

		Result status = call(HttpMethod.GET, "/user/me/privacy", null, (String) tokens.get("accessToken"));
		assertThat(status.status()).isEqualTo(200);
		assertThat(json.parseMap(status.text())).containsEntry("consentUpToDate", true);

		// the refresh token is single-use (rotation)
		assertThat(call(HttpMethod.POST, "/auth/refreshToken", "{\"refreshToken\":\"" + refresh + "\"}", null).status())
				.isEqualTo(200);
		assertThat(call(HttpMethod.POST, "/auth/refreshToken", "{\"refreshToken\":\"" + refresh + "\"}", null).status())
				.isEqualTo(401);
	}

	@Test
	void userChangesOwnPassword() {
		String email = "privacy-password@example.com";
		Map<String, Object> old = register(email);
		String token = (String) old.get("accessToken");
		String change = "{\"currentPassword\":\"%s\",\"newPassword\":\"%s\"}";
		String login = "{\"email\":\"" + email + "\",\"password\":\"%s\"}";
		String refresh = "{\"refreshToken\":\"%s\"}";

		assertThat(call(HttpMethod.PUT, "/user/me/password", change.formatted("secret123", "newSecret1"), null).status()).isEqualTo(401);
		assertThat(call(HttpMethod.PUT, "/user/me/password", change.formatted("wrong", "newSecret1"), token).status()).isEqualTo(403);
		assertThat(call(HttpMethod.PUT, "/user/me/password", change.formatted("secret123", "123"), token).status()).isEqualTo(400);
		// 40 Cyrillic letters are 80 bytes, bcrypt accepts 72
		assertThat(call(HttpMethod.PUT, "/user/me/password", change.formatted("secret123", "ж".repeat(40)), token).status())
				.isEqualTo(400);
		assertThat(call(HttpMethod.POST, "/auth/login", login.formatted("secret123"), null).status()).isEqualTo(200);

		Result changed = call(HttpMethod.PUT, "/user/me/password", change.formatted("secret123", "newSecret1"), token);
		assertThat(changed.status()).isEqualTo(200);
		assertThat(call(HttpMethod.POST, "/auth/login", login.formatted("secret123"), null).status()).isEqualTo(401);
		assertThat(call(HttpMethod.POST, "/auth/login", login.formatted("newSecret1"), null).status()).isEqualTo(200);
		// the other sessions are ended, the current one goes on
		assertThat(call(HttpMethod.POST, "/auth/refreshToken", refresh.formatted(old.get("refreshToken")), null).status())
				.isEqualTo(401);
		assertThat(call(HttpMethod.POST, "/auth/refreshToken",
				refresh.formatted(json.parseMap(changed.text()).get("refreshToken")), null).status()).isEqualTo(200);
	}

	@Test
	void googleAccountCreatesPassword() {
		String email = "privacy-google@example.com";
		String token = (String) register(email).get("accessToken");
		var user = userRepository.findByEmail(email).orElseThrow();
		user.setAuthProvider(ua.edu.zsea.sosna.stroke.model.AuthProvider.GOOGLE);
		user.setPasswordSet(false);
		userRepository.save(user);
		assertThat(json.parseMap(call(HttpMethod.GET, "/user/profile", null, token).text())).containsEntry("hasPassword", false);

		assertThat(call(HttpMethod.PUT, "/user/me/password", "{\"newPassword\":\"newSecret1\"}", token).status()).isEqualTo(200);
		assertThat(json.parseMap(call(HttpMethod.GET, "/user/profile", null, token).text())).containsEntry("hasPassword", true)
				.containsEntry("authProvider", "GOOGLE");
		assertThat(call(HttpMethod.POST, "/auth/login", "{\"email\":\"" + email + "\",\"password\":\"newSecret1\"}", null).status())
				.isEqualTo(200);
		// from now on the password is asked for
		assertThat(call(HttpMethod.PUT, "/user/me/password", "{\"newPassword\":\"newSecret2\"}", token).status()).isEqualTo(403);
		assertThat(call(HttpMethod.POST, "/user/me/deletion-request", "{\"confirm\":true}", token).status()).isEqualTo(403);
	}

	@Test
	void recordsOfAllUsersAreOnlyForAdministrators() {
		String email = "privacy-crud@example.com";
		String token = (String) register(email).get("accessToken");
		for (String path : new String[] { "/games", "/games/1", "/games/userValues", "/gameStatss", "/gameStatss/1" }) {
			assertThat(call(HttpMethod.GET, path, null, token).status()).as(path).isEqualTo(403);
			assertThat(call(HttpMethod.DELETE, path, null, token).status()).as(path).isEqualTo(403);
		}
		// own games are still available
		assertThat(call(HttpMethod.GET, "/game-sessions/my", null, token).status()).isEqualTo(200);

		var user = userRepository.findByEmail(email).orElseThrow();
		user.setRole(ua.edu.zsea.sosna.stroke.model.Roles.ADMIN);
		userRepository.save(user);
		assertThat(call(HttpMethod.GET, "/games", null, token).status()).isEqualTo(200);
		assertThat(call(HttpMethod.GET, "/gameStatss", null, token).status()).isEqualTo(200);
	}

	@Test
	void nothingIsStoredWithoutConsent() {
		String email = "privacy-no-consent@example.com";
		String token = (String) register(email).get("accessToken");
		var user = userRepository.findByEmail(email).orElseThrow();
		user.setPrivacyAcceptedAt(null);
		userRepository.save(user);
		String series = """
				{"exerciseId":"pinch","startedAt":"2026-10-07T10:00:00Z","attempts":10,"successes":5,"startLevel":1,"endLevel":2}""";
		String calibration = """
				{"kind":"full","ranges":{"d2":{"xr":0.9,"xg":0.3,"unavailable":false}}}""";

		Result refused = call(HttpMethod.POST, "/exercise-series", series, token);
		assertThat(refused.status()).isEqualTo(428);
		assertThat(refused.text()).contains("PRIVACY_CONSENT_REQUIRED");
		assertThat(call(HttpMethod.POST, "/calibrations", calibration, token).status()).isEqualTo(428);
		assertThat(call(HttpMethod.POST, "/game-sessions", SESSION_JSON, token).status()).isEqualTo(428);
		assertThat(call(HttpMethod.GET, "/exercise-series/my", null, token).text()).isEqualTo("[]");
		assertThat(call(HttpMethod.GET, "/calibrations/latest", null, token).status()).isEqualTo(404);
		assertThat(call(HttpMethod.GET, "/game-sessions/my", null, token).text()).isEqualTo("[]");

		assertThat(call(HttpMethod.POST, "/user/me/privacy/consent", null, token).status()).isEqualTo(200);
		assertThat(call(HttpMethod.POST, "/exercise-series", series, token).status()).isEqualTo(201);
		assertThat(call(HttpMethod.POST, "/calibrations", calibration, token).status()).isEqualTo(201);
		assertThat(call(HttpMethod.POST, "/game-sessions", SESSION_JSON, token).status()).isEqualTo(201);
	}

	@Test
	void exportContainsAllPersonalData() throws IOException {
		String token = (String) register("privacy-export@example.com").get("accessToken");
		assertThat(call(HttpMethod.POST, "/game-sessions", SESSION_JSON, token).status()).isEqualTo(201);

		Result exported = call(HttpMethod.GET, "/user/me/export?format=json", null, token);
		assertThat(exported.status()).isEqualTo(200);
		Map<String, Object> data = json.parseMap(exported.text());
		@SuppressWarnings("unchecked")
		Map<String, Object> profile = (Map<String, Object>) data.get("profile");
		assertThat(profile).containsEntry("email", "privacy-export@example.com")
				.doesNotContainKey("password");
		assertThat((java.util.List<?>) data.get("game_stats")).hasSize(1);
		assertThat((java.util.List<?>) data.get("game_motions")).hasSize(1);
		assertThat(exported.text()).doesNotContain("{noop}").doesNotContain("{bcrypt}");

		Result csv = call(HttpMethod.GET, "/user/me/export?format=csv", null, token);
		assertThat(csv.status()).isEqualTo(200);
		Map<String, String> files = new HashMap<>();
		try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(csv.body()))) {
			for (ZipEntry e; (e = zip.getNextEntry()) != null;) {
				files.put(e.getName(), new String(zip.readAllBytes(), StandardCharsets.UTF_8));
			}
		}
		assertThat(files).containsKeys("profile.csv", "game_stats.csv", "game_motions.csv", "exercise_series.csv");
		assertThat(files.get("profile.csv")).contains("privacy-export@example.com");

		assertThat(call(HttpMethod.GET, "/user/me/export?format=xml", null, token).status()).isEqualTo(400);
		assertThat(call(HttpMethod.GET, "/user/me/export", null, null).status()).isEqualTo(401);
	}

	@Test
	void deletionRequestIsExecutedAfterGracePeriod() {
		String email = "privacy-delete@example.com";
		String token = (String) register(email).get("accessToken");
		assertThat(call(HttpMethod.POST, "/game-sessions", SESSION_JSON, token).status()).isEqualTo(201);
		Long userId = userRepository.findByEmail(email).orElseThrow().getId();

		assertThat(call(HttpMethod.POST, "/user/me/deletion-request", "{\"password\":\"wrong\",\"confirm\":true}", token)
				.status()).isEqualTo(403);
		assertThat(call(HttpMethod.POST, "/user/me/deletion-request", "{\"password\":\"secret123\"}", token).status())
				.isEqualTo(400);

		Result requested = call(HttpMethod.POST, "/user/me/deletion-request",
				"{\"password\":\"secret123\",\"confirm\":true}", token);
		assertThat(requested.status()).isEqualTo(202);
		assertThat(json.parseMap(requested.text()).get("deletionScheduledAt")).isNotNull();

		// cancellation and a repeated request
		Result cancelled = call(HttpMethod.DELETE, "/user/me/deletion-request", null, token);
		assertThat(json.parseMap(cancelled.text()).get("deletionRequestedAt")).isNull();
		call(HttpMethod.POST, "/user/me/deletion-request", "{\"password\":\"secret123\",\"confirm\":true}", token);

		// nothing is deleted before the grace period ends
		retentionService.run();
		assertThat(userRepository.findById(userId)).isPresent();

		retentionService.setClock(Clock.offset(Clock.systemUTC(), Duration.ofDays(15)));
		retentionService.run();
		assertThat(userRepository.findById(userId)).isEmpty();
		assertThat(gameStatsRepository.findAllByUserIdOrderByStartDesc(userId)).isEmpty();
		assertThat(call(HttpMethod.POST, "/auth/login", "{\"email\":\"" + email + "\",\"password\":\"secret123\"}", null)
				.status()).isEqualTo(401);
	}

	@Test
	void inactiveProfilesAreAnonymized() {
		String email = "privacy-inactive@example.com";
		String token = (String) register(email).get("accessToken");
		assertThat(call(HttpMethod.POST, "/game-sessions", SESSION_JSON, token).status()).isEqualTo(201);
		var user = userRepository.findByEmail(email).orElseThrow();
		user.setLastLoginAt(OffsetDateTime.now().minusDays(800));
		user.setBio("about me");
		userRepository.save(user);

		retentionService.run();

		var anonymized = userRepository.findById(user.getId()).orElseThrow();
		assertThat(anonymized.getAnonymizedAt()).isNotNull();
		assertThat(anonymized.getEmail()).endsWith("@anonymized.invalid");
		assertThat(anonymized.getFullName()).isEqualTo(AccountErasureService.ANONYMIZED_NAME);
		assertThat(anonymized.getBio()).isNull();
		// anonymised statistics remain
		assertThat(gameStatsRepository.findAllByUserIdOrderByStartDesc(user.getId())).hasSize(1);
		assertThat(userRepository.findByEmail(email)).isEmpty();
	}
}
