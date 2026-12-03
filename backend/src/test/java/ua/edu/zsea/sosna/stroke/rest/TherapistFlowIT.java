package ua.edu.zsea.sosna.stroke.rest;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.json.JsonParser;
import org.springframework.boot.json.JsonParserFactory;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.web.client.RestClient;

import ua.edu.zsea.sosna.stroke.StrokeApplication;
import ua.edu.zsea.sosna.stroke.domain.TherapistInvitation;
import ua.edu.zsea.sosna.stroke.domain.User;
import ua.edu.zsea.sosna.stroke.model.Roles;
import ua.edu.zsea.sosna.stroke.repos.ExercisePlanRepository;
import ua.edu.zsea.sosna.stroke.repos.TherapistInvitationRepository;
import ua.edu.zsea.sosna.stroke.repos.TherapistPatientRepository;
import ua.edu.zsea.sosna.stroke.repos.UserRepository;
import ua.edu.zsea.sosna.stroke.service.privacy.AccountErasureService;
import ua.edu.zsea.sosna.stroke.util.TokenHasher;

/** Specialist dashboard: roles, access granted by the patient, journal, settings (docs/api-exercise.md) */
@SpringBootTest(classes = StrokeApplication.class, webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class TherapistFlowIT {

	static final String SETTINGS = """
			{"exercises":["pinch","opposition"],"repetitionsPerSeries":8,
			 "levels":{"Lmin":1,"Lmax":6,"thetaG1":0.5,"dTheta":0.05,"tHold1":0.5,"dTHold":0.15,
			   "tMax1":8,"dTMax":0.5,"tMaxMin":2},
			 "isolationMin":{"1":0.6,"2":0.6,"3":0.4,"4":0.4,"5":0.5},
			 "dxMin":{"distance":0.15,"openness":0.15,"flexion":0.35},"targetFrequencyHz":0.25}
			""";

	@LocalServerPort
	private int port;
	@Autowired
	private UserRepository userRepository;
	@Autowired
	private TherapistPatientRepository linkRepository;
	@Autowired
	private TherapistInvitationRepository invitationRepository;
	@Autowired
	private ExercisePlanRepository planRepository;
	@Autowired
	private AccountErasureService erasureService;

	private final JsonParser json = JsonParserFactory.getJsonParser();
	private RestClient client;

	private record Result(int status, String body) {
	}

	@BeforeEach
	void setUp() {
		client = RestClient.create("http://localhost:" + port + "/api");
	}

	private Result call(final HttpMethod method, final String path, final String body, final String token) {
		final RestClient.RequestBodySpec spec = client.method(method).uri(path);
		if (token != null) {
			spec.header("Authorization", "Bearer " + token);
		}
		if (body != null) {
			spec.contentType(MediaType.APPLICATION_JSON).body(body);
		}
		return spec.exchange(
				(req, res) -> new Result(res.getStatusCode().value(), new String(res.getBody().readAllBytes())));
	}

	private Result get(final String path, final String token) {
		return call(HttpMethod.GET, path, null, token);
	}

	private String register(final String email) {
		final Result r = call(HttpMethod.POST, "/auth/register", "{\"fullname\":\"Name " + email + "\",\"email\":\""
				+ email + "\",\"password\":\"secret123\",\"acceptPrivacy\":true}", null);
		assertThat(r.status()).isEqualTo(200);
		return (String) json.parseMap(r.body()).get("accessToken");
	}

	private Long idOf(final String email) {
		return userRepository.findByEmail(email).orElseThrow().getId();
	}

	/** The role is read from the DB on every request, so the token issued before stays valid */
	private String registerWithRole(final String email, final Roles role) {
		final String token = register(email);
		final User user = userRepository.findByEmail(email).orElseThrow();
		user.setRole(role);
		userRepository.save(user);
		return token;
	}

	private Result grant(final String therapistEmail, final String patientToken) {
		return call(HttpMethod.POST, "/v1/patients/me/specialists", "{\"email\":\"" + therapistEmail + "\"}", patientToken);
	}

	@Test
	void specialistSeesOnlyPatientsWhoGrantedAccess() {
		final String therapist = registerWithRole("th1@example.com", Roles.SPECIALIST);
		final String patient = register("th1-patient@example.com");
		final String stranger = register("th1-stranger@example.com");
		final Long patientId = idOf("th1-patient@example.com");
		final Long strangerId = idOf("th1-stranger@example.com");
		final String recent = ExerciseFlowIT.SERIES.replace("2026-11-13T10:00:00.000Z",
				OffsetDateTime.now().minusMinutes(5).toString());
		assertThat(call(HttpMethod.POST, "/exercise-series", recent, patient).status()).isEqualTo(201);
		assertThat(call(HttpMethod.POST, "/exercise-series", ExerciseFlowIT.SERIES.replace("2026-11", "2025-11"),
				patient).status()).isEqualTo(201);
		assertThat(call(HttpMethod.POST, "/calibrations", ExerciseFlowIT.CALIBRATION, patient).status())
				.isEqualTo(201);

		// nothing before consent
		assertThat(json.parseList(get("/v1/specialists/patients", therapist).body())).isEmpty();
		assertThat(get("/v1/patients/" + patientId + "/sessions", therapist).status()).isEqualTo(404);

		assertThat(grant("th1@example.com", patient).status()).isEqualTo(201);
		assertThat(grant("th1@example.com", patient).status()).isEqualTo(201); // repeated — no duplicates

		final List<Object> patients = json.parseList(get("/v1/specialists/patients?tz=Europe/Kyiv", therapist).body());
		assertThat(patients).hasSize(1);
		final Map<?, ?> p = (Map<?, ?>) patients.get(0);
		assertThat(p.get("seriesLast7Days")).isEqualTo(1);
		assertThat(p.get("sessionsLast7Days")).isEqualTo(1);
		assertThat(((Number) p.get("successRatePct")).doubleValue()).isEqualTo(66.7);
		assertThat(((Map<?, ?>) p.get("calibration")).get("kind")).isEqualTo("full");

		final String base = "/v1/patients/" + patientId;
		assertThat(json.parseList(get(base + "/sessions", therapist).body())).hasSize(2);
		assertThat(json.parseList(get(base + "/sessions?to=2026-01-01T00:00:00Z", therapist).body())).hasSize(1);
		assertThat(json.parseList(get(base + "/sessions?exercise=opposition", therapist).body())).isEmpty();
		assertThat(json.parseList(get(base + "/calibrations", therapist).body())).hasSize(1);

		// other patients, other specialists, other roles
		for (final String path : new String[] { "/sessions", "/plan?date=2026-01-01", "/calibrations", "/exercise-configs" }) {
			assertThat(get("/v1/patients/" + strangerId + path, therapist).status()).isEqualTo(404);
		}
		assertThat(call(HttpMethod.PUT, "/v1/patients/" + strangerId + "/exercise-configs", SETTINGS,
				therapist).status()).isEqualTo(404);
		final String other = registerWithRole("th1-other@example.com", Roles.SPECIALIST);
		assertThat(get(base + "/sessions", other).status()).isEqualTo(404);
		assertThat(get("/v1/specialists/patients", stranger).status()).isEqualTo(403);
		assertThat(get("/v1/specialists/patients", null).status()).isEqualTo(401);

		// revoking takes effect immediately
		final Long therapistId = idOf("th1@example.com");
		assertThat(json.parseList(get("/v1/patients/me/specialists", patient).body())).hasSize(1);
		assertThat(call(HttpMethod.DELETE, "/v1/patients/me/specialists/" + therapistId, null, patient).status()).isEqualTo(204);
		assertThat(get(base + "/sessions", therapist).status()).isEqualTo(404);
	}

	@Test
	void accessCanBeGrantedOnlyToSpecialist() {
		final String patient = register("th2-patient@example.com");
		register("th2-user@example.com");
		assertThat(grant("th2-user@example.com", patient).status()).isEqualTo(404);
		assertThat(grant("th2-nobody@example.com", patient).status()).isEqualTo(404);
		final String therapist = registerWithRole("th2@example.com", Roles.SPECIALIST);
		assertThat(grant("th2@example.com", therapist).status()).isEqualTo(400);
	}

	@Test
	void settingsFromSpecialistReachThePatient() {
		final String therapist = registerWithRole("th3@example.com", Roles.SPECIALIST);
		final String patient = register("th3-patient@example.com");
		grant("th3@example.com", patient);
		final String path = "/v1/patients/" + idOf("th3-patient@example.com") + "/exercise-configs";

		assertThat(get(path, therapist).status()).isEqualTo(404);
		assertThat(call(HttpMethod.PUT, path, SETTINGS, therapist).status()).isEqualTo(200);
		assertThat(call(HttpMethod.PUT, path, SETTINGS.replace("\"repetitionsPerSeries\":8", "\"repetitionsPerSeries\":12"),
				therapist).status()).isEqualTo(200);
		final Map<String, Object> mine = json.parseMap(get("/exercise-settings/my", patient).body());
		assertThat(mine.get("repetitionsPerSeries")).isEqualTo(12);
		assertThat(mine.get("exercises")).isEqualTo(List.of("pinch", "opposition"));

		assertThat(call(HttpMethod.PUT, path, SETTINGS.replace("\"Lmax\":6", "\"Lmax\":0"), therapist).status())
				.isEqualTo(400);
		assertThat(call(HttpMethod.PUT, path, SETTINGS, patient).status()).isEqualTo(403);
	}

	@Test
	void invitationLinksThePatientOnce() {
		final String therapist = registerWithRole("th6@example.com", Roles.SPECIALIST);
		final String patient = register("th6-patient@example.com");
		final String second = register("th6-second@example.com");
		assertThat(call(HttpMethod.POST, "/v1/specialists/invitations", null, patient).status()).isEqualTo(403);

		final Result created = call(HttpMethod.POST, "/v1/specialists/invitations", null, therapist);
		assertThat(created.status()).isEqualTo(201);
		final String code = (String) json.parseMap(created.body()).get("code");
		assertThat(code).matches("[2-9A-HJKMNP-Z]{8}");
		assertThat(get("/v1/invitations/" + code, null).status()).isEqualTo(401);
		assertThat(json.parseMap(get("/v1/invitations/" + code, patient).body()).get("specialistName"))
				.isEqualTo("Name th6@example.com");
		// looking at the invitation grants nothing
		assertThat(json.parseList(get("/v1/specialists/patients", therapist).body())).isEmpty();

		// the specialist cannot accept it, and the failed attempt does not use the code up
		assertThat(call(HttpMethod.POST, "/v1/invitations/" + code + "/accept", null, therapist).status())
				.isEqualTo(400);
		final String typed = code.substring(0, 4).toLowerCase() + "-" + code.substring(4);
		assertThat(call(HttpMethod.POST, "/v1/invitations/" + typed + "/accept", null, patient).status())
				.isEqualTo(201);
		assertThat(json.parseList(get("/v1/specialists/patients", therapist).body())).hasSize(1);
		assertThat(call(HttpMethod.POST, "/v1/invitations/" + code + "/accept", null, second).status())
				.isEqualTo(404);

		// expired
		invitationRepository.save(new TherapistInvitation(TokenHasher.sha256("EXPIRED2"), idOf("th6@example.com"),
				OffsetDateTime.now().minusMinutes(1)));
		assertThat(call(HttpMethod.POST, "/v1/invitations/EXPIRED2/accept", null, second).status()).isEqualTo(404);
	}

	@Test
	void planIsInForceUntilTheNextOne() {
		final String therapist = registerWithRole("th7@example.com", Roles.SPECIALIST);
		final String patient = register("th7-patient@example.com");
		grant("th7@example.com", patient);
		final Long id = idOf("th7-patient@example.com");
		final String path = "/v1/patients/" + id + "/plan";
		final LocalDate today = LocalDate.now(ZoneOffset.UTC);
		final String item = "{\"exerciseId\":\"pinch\",\"series\":2}";

		assertThat(json.parseMap(get(path + "?date=" + today, therapist).body()).get("date")).isNull();
		assertThat(call(HttpMethod.PUT, path, plan(today, item), therapist).status()).isEqualTo(200);
		assertThat(call(HttpMethod.PUT, path, plan(today.plusDays(2), ""), therapist).status()).isEqualTo(200);
		assertThat((List<?>) json.parseMap(get("/v1/patients/me/plan?date=" + today.plusDays(1), patient).body())
				.get("items")).hasSize(1);
		assertThat((List<?>) json.parseMap(get("/v1/patients/me/plan?date=" + today.plusDays(2), patient).body())
				.get("items")).isEmpty();

		for (final String wrong : new String[] { plan(today.minusDays(1), item), plan(today, item + "," + item),
				plan(today, item.replace("pinch", "juggling")), plan(today, item.replace("2", "0")) }) {
			assertThat(call(HttpMethod.PUT, path, wrong, therapist).status()).as(wrong).isEqualTo(400);
		}
		assertThat(call(HttpMethod.PUT, path, plan(today, item), patient).status()).isEqualTo(403);

		// 3 series done, 2 of them planned
		final String series = ExerciseFlowIT.SERIES.replace("2026-11-13T10:00:00.000Z", OffsetDateTime.now().toString());
		for (int i = 0; i < 3; i++) {
			assertThat(call(HttpMethod.POST, "/exercise-series", series, patient).status()).isEqualTo(201);
		}
		final Map<String, Object> summary = json.parseMap(get("/v1/specialists/patients/" + id, therapist).body());
		assertThat(summary.get("plannedLast7Days")).isEqualTo(2);
		assertThat(summary.get("plannedDoneLast7Days")).isEqualTo(2);
		assertThat(summary.get("seriesLast7Days")).isEqualTo(3);

		assertThat(json.parseMap(get("/v1/specialists/patients/" + id, therapist).body()).get("alerts"))
				.isEqualTo(List.of());
		// the plan is erased with the account
		erasureService.delete(id);
		assertThat(planRepository.findByPatientIdOrderByPlanDateAsc(id)).isEmpty();
	}

	private static String plan(final LocalDate date, final String items) {
		return "{\"date\":\"" + date + "\",\"items\":[" + items + "]}";
	}

	@Test
	void unavailabilityFollowsTheCurrentMinimumRange() {
		final String therapist = registerWithRole("th8@example.com", Roles.SPECIALIST);
		final String patient = register("th8-patient@example.com");
		grant("th8@example.com", patient);
		final Long id = idOf("th8-patient@example.com");
		call(HttpMethod.POST, "/calibrations", ExerciseFlowIT.CALIBRATION, patient);
		final String path = "/v1/patients/" + id + "/exercise-configs";
		// the calibrated range of d2 is 0.84
		call(HttpMethod.PUT, path,
				SETTINGS.replace("\"targetFrequencyHz\"", "\"dxMinByMetric\":{\"d2\":0.9},\"targetFrequencyHz\""),
				therapist);
		final List<?> alerts = (List<?>) json.parseMap(get("/v1/specialists/patients/" + id, therapist).body())
				.get("alerts");
		assertThat(alerts).hasSize(1);
		assertThat(((Map<?, ?>) alerts.get(0)).get("type")).isEqualTo("EXERCISE_UNAVAILABLE");
		assertThat(((Map<?, ?>) alerts.get(0)).get("exercises")).isEqualTo(List.of("pinch"));
		call(HttpMethod.PUT, path, SETTINGS, therapist);
		assertThat(json.parseMap(get("/v1/specialists/patients/" + id, therapist).body()).get("alerts"))
				.isEqualTo(List.of());
	}

	@Test
	void administratorAssignsRole() {
		final String admin = registerWithRole("th4-admin@example.com", Roles.ADMIN);
		final String therapist = register("th4@example.com");
		final String patient = register("th4-patient@example.com");
		final Long id = idOf("th4@example.com");
		final String body = "{\"role\":\"SPECIALIST\"}";
		assertThat(call(HttpMethod.PUT, "/users/" + id + "/role", body, therapist).status()).isEqualTo(403);
		assertThat(call(HttpMethod.PUT, "/users/" + id + "/role", body, admin).status()).isEqualTo(204);
		assertThat(json.parseMap(get("/user/profile", therapist).body()).get("role")).isEqualTo("SPECIALIST");
		grant("th4@example.com", patient);

		// a user who is no longer a specialist loses the patients
		call(HttpMethod.PUT, "/users/" + id + "/role", "{\"role\":\"PATIENT\"}", admin);
		assertThat(get("/v1/specialists/patients", therapist).status()).isEqualTo(403);
		call(HttpMethod.PUT, "/users/" + id + "/role", body, admin);
		assertThat(json.parseList(get("/v1/specialists/patients", therapist).body())).isEmpty();
	}

	@Test
	void administratorListsAndCreatesUsers() {
		final String admin = registerWithRole("th9-admin@example.com", Roles.ADMIN);
		final String patient = register("th9-patient@example.com");
		final String body = "{\"fullName\":\"New Doctor\",\"email\":\"th9-new@example.com\",\"password\":\"secret123\",\"role\":\"SPECIALIST\"}";
		assertThat(get("/users", patient).status()).isEqualTo(403);
		assertThat(call(HttpMethod.POST, "/users", body, patient).status()).isEqualTo(403);

		assertThat(call(HttpMethod.POST, "/users", body, admin).status()).isEqualTo(201);
		assertThat(call(HttpMethod.POST, "/users", body, admin).status()).isEqualTo(409);
		for (final String wrong : new String[] { body.replace("secret123", "123"), body.replace("New Doctor", " "),
				body.replace("th9-new@example.com", "nobody"), body.replace("SPECIALIST", "KING") }) {
			assertThat(call(HttpMethod.POST, "/users", wrong, admin).status()).as(wrong).isEqualTo(400);
		}
		final Result list = get("/users", admin);
		assertThat(list.body()).contains("New Doctor").doesNotContain("password");

		// the new specialist can sign in and work
		final Result login = call(HttpMethod.POST, "/auth/login",
				"{\"email\":\"th9-new@example.com\",\"password\":\"secret123\"}", null);
		assertThat(login.status()).isEqualTo(200);
		assertThat(get("/v1/specialists/patients", (String) json.parseMap(login.body()).get("accessToken")).status())
				.isEqualTo(200);

		assertThat(call(HttpMethod.PUT, "/users/" + idOf("th9-admin@example.com") + "/role", "{\"role\":\"PATIENT\"}",
				admin).status()).isEqualTo(400);
	}

	@Test
	void administratorSetsNewPassword() {
		final String admin = registerWithRole("th10-admin@example.com", Roles.ADMIN);
		final String patient = register("th10-patient@example.com");
		final String login = "{\"email\":\"th10-patient@example.com\",\"password\":\"%s\"}";
		final String body = "{\"newPassword\":\"%s\"}";
		final String path = "/users/" + idOf("th10-patient@example.com") + "/password";
		final Result old = call(HttpMethod.POST, "/auth/login", login.formatted("secret123"), null);
		assertThat(old.status()).isEqualTo(200);

		assertThat(call(HttpMethod.PUT, path, body.formatted("fromAdmin1"), patient).status()).isEqualTo(403);
		assertThat(call(HttpMethod.PUT, path, body.formatted("123"), admin).status()).isEqualTo(400);
		assertThat(call(HttpMethod.PUT, "/users/999999/password", body.formatted("fromAdmin1"), admin).status()).isEqualTo(404);
		assertThat(call(HttpMethod.PUT, "/users/" + idOf("th10-admin@example.com") + "/password", body.formatted("fromAdmin1"),
				admin).status()).isEqualTo(400);

		assertThat(call(HttpMethod.PUT, path, body.formatted("fromAdmin1"), admin).status()).isEqualTo(204);
		assertThat(call(HttpMethod.POST, "/auth/login", login.formatted("secret123"), null).status()).isEqualTo(401);
		assertThat(call(HttpMethod.POST, "/auth/login", login.formatted("fromAdmin1"), null).status()).isEqualTo(200);
		// the old sessions cannot be prolonged
		assertThat(call(HttpMethod.POST, "/auth/refreshToken",
				"{\"refreshToken\":\"" + json.parseMap(old.body()).get("refreshToken") + "\"}", null).status()).isEqualTo(401);
	}

	@Test
	void erasureRemovesLinks() {
		registerWithRole("th5@example.com", Roles.SPECIALIST);
		final String a = register("th5-a@example.com");
		final String b = register("th5-b@example.com");
		grant("th5@example.com", a);
		grant("th5@example.com", b);
		final Long therapistId = idOf("th5@example.com");
		erasureService.delete(idOf("th5-a@example.com"));
		assertThat(linkRepository.findByTherapistId(therapistId)).hasSize(1);
		erasureService.anonymize(idOf("th5-b@example.com"));
		assertThat(linkRepository.findByTherapistId(therapistId)).isEmpty();
		grant("th5@example.com", register("th5-c@example.com"));
		invitationRepository.save(new TherapistInvitation("unused", therapistId, OffsetDateTime.now().plusDays(1)));
		erasureService.delete(therapistId);
		assertThat(userRepository.findByEmail("th5@example.com")).isEmpty();
	}

}
