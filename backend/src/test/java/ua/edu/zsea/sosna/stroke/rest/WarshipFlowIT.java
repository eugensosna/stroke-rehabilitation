package ua.edu.zsea.sosna.stroke.rest;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Base64;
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
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.web.client.RestClient;

import ua.edu.zsea.sosna.stroke.StrokeApplication;
import ua.edu.zsea.sosna.stroke.domain.User;
import ua.edu.zsea.sosna.stroke.model.Roles;
import ua.edu.zsea.sosna.stroke.repos.DonationProofRepository;
import ua.edu.zsea.sosna.stroke.repos.UserRepository;
import ua.edu.zsea.sosna.stroke.service.privacy.AccountErasureService;

/** Warship page once a day, donation receipt, review by the administrator (docs/api-profile.md) */
@SpringBootTest(classes = StrokeApplication.class, webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class WarshipFlowIT {

	private static final String PNG = "data:image/png;base64,"
			+ Base64.getEncoder().encodeToString(new byte[] { (byte) 0x89, 'P', 'N', 'G', 13, 10, 26, 10, 0, 0 });

	@LocalServerPort
	private int port;

	@Autowired
	private UserRepository userRepository;

	@Autowired
	private DonationProofRepository proofRepository;

	@Autowired
	private AccountErasureService erasureService;

	private final JsonParser json = JsonParserFactory.getJsonParser();
	private RestClient client;

	private record Result(int status, String body) {
	}

	@BeforeEach
	void setUp() {
		client = RestClient.builder().baseUrl("http://localhost:" + port + "/api")
				.defaultStatusHandler(HttpStatusCode::isError, (req, res) -> {
				}).build();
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

	private Map<String, Object> status(final String token) {
		final Result r = call(HttpMethod.GET, "/user/warship?tz=Europe/Kyiv", null, token);
		assertThat(r.status()).isEqualTo(200);
		return json.parseMap(r.body());
	}

	private String register(final String email) {
		final Result r = call(HttpMethod.POST, "/auth/register", "{\"fullname\":\"Name " + email + "\",\"email\":\""
				+ email + "\",\"password\":\"secret123\",\"acceptPrivacy\":true}", null);
		assertThat(r.status()).isEqualTo(200);
		return (String) json.parseMap(r.body()).get("accessToken");
	}

	private String registerAdmin(final String email) {
		final String token = register(email);
		final User user = userRepository.findByEmail(email).orElseThrow();
		user.setRole(Roles.ADMIN);
		userRepository.save(user);
		return token;
	}

	private Long idOf(final String email) {
		return userRepository.findByEmail(email).orElseThrow().getId();
	}

	private static String upload(final String dataUrl) {
		return "{\"fileName\":\"receipt.png\",\"dataUrl\":\"" + dataUrl + "\",\"comment\":\"monobank 500 UAH\"}";
	}

	@Test
	void publicConfig_enabledByDefault_noSignInNeeded() {
		final Result r = call(HttpMethod.GET, "/public/warship", null, null);
		assertThat(r.status()).isEqualTo(200);
		assertThat(json.parseMap(r.body())).containsEntry("enabled", true);
	}

	@Test
	void shownOnceADay() {
		final String token = register("ws1@example.com");
		assertThat(status(token)).containsEntry("enabled", true).containsEntry("exempt", false)
				.containsEntry("showToday", true);

		assertThat(call(HttpMethod.POST, "/user/warship/shown", null, token).status()).isEqualTo(204);
		assertThat(status(token)).containsEntry("showToday", false);
	}

	@Test
	void receiptApproved_userPlaysWithoutWarship_fileDeleted() {
		final String user = register("ws2@example.com");
		final String admin = registerAdmin("ws2-admin@example.com");
		final Long userId = idOf("ws2@example.com");

		assertThat(call(HttpMethod.POST, "/user/warship/proof", upload(PNG), user).status()).isEqualTo(200);
		@SuppressWarnings("unchecked")
		final Map<String, Object> proof = (Map<String, Object>) status(user).get("proof");
		assertThat(proof).containsEntry("status", "PENDING").containsEntry("fileName", "receipt.png");

		// the review list and the file are for administrators only
		assertThat(call(HttpMethod.GET, "/users/donation-proofs", null, user).status()).isEqualTo(403);
		final List<Object> pending = json.parseList(call(HttpMethod.GET, "/users/donation-proofs", null, admin).body());
		final List<Object> emails = pending.stream().map(p -> ((Map<?, ?>) p).get("email")).map(Object.class::cast).toList();
		assertThat(emails).contains("ws2@example.com");
		final Result file = call(HttpMethod.GET, "/users/donation-proofs/" + userId + "/file", null, admin);
		assertThat(json.parseMap(file.body())).containsEntry("dataUrl", PNG);

		assertThat(call(HttpMethod.POST, "/users/donation-proofs/" + userId + "/approve", null, admin).status())
				.isEqualTo(204);
		assertThat(status(user)).containsEntry("exempt", true).containsEntry("showToday", false);
		assertThat(proofRepository.findById(userId).orElseThrow().getFileData()).isNull();
		assertThat(call(HttpMethod.POST, "/users/donation-proofs/" + userId + "/approve", null, admin).status())
				.isEqualTo(409);
	}

	@Test
	void receiptRejected_userMayAttachAnother() {
		final String user = register("ws3@example.com");
		final String admin = registerAdmin("ws3-admin@example.com");
		final Long userId = idOf("ws3@example.com");

		call(HttpMethod.POST, "/user/warship/proof", upload(PNG), user);
		assertThat(call(HttpMethod.POST, "/users/donation-proofs/" + userId + "/reject", null, admin).status())
				.isEqualTo(204);
		assertThat(status(user)).containsEntry("exempt", false);
		assertThat(call(HttpMethod.GET, "/users/donation-proofs/" + userId + "/file", null, admin).status())
				.isEqualTo(404);

		assertThat(call(HttpMethod.POST, "/user/warship/proof", upload(PNG), user).status()).isEqualTo(200);
		@SuppressWarnings("unchecked")
		final Map<String, Object> proof = (Map<String, Object>) status(user).get("proof");
		assertThat(proof).containsEntry("status", "PENDING");
	}

	@Test
	void onlyImagesAndPdfAreAccepted() {
		final String user = register("ws4@example.com");
		final String html = "data:text/html;base64," + Base64.getEncoder().encodeToString("<b>x</b>".getBytes());
		// declared as PNG, but the content is not
		final String fake = "data:image/png;base64," + Base64.getEncoder().encodeToString("<b>x</b>".getBytes());

		assertThat(call(HttpMethod.POST, "/user/warship/proof", upload(html), user).status()).isEqualTo(400);
		assertThat(call(HttpMethod.POST, "/user/warship/proof", upload(fake), user).status()).isEqualTo(400);
	}

	@Test
	void administratorSetsExemptionDirectly() {
		final String user = register("ws5@example.com");
		final String admin = registerAdmin("ws5-admin@example.com");
		final String path = "/users/" + idOf("ws5@example.com") + "/warship-exempt";

		assertThat(call(HttpMethod.PUT, path, "{\"exempt\":true}", user).status()).isEqualTo(403);
		assertThat(call(HttpMethod.PUT, path, "{\"exempt\":true}", admin).status()).isEqualTo(204);
		assertThat(status(user)).containsEntry("exempt", true);
		assertThat(call(HttpMethod.PUT, path, "{\"exempt\":false}", admin).status()).isEqualTo(204);
		assertThat(status(user)).containsEntry("exempt", false);
	}

	@Test
	void erasure_deletesTheReceipt() {
		final String user = register("ws6@example.com");
		final Long userId = idOf("ws6@example.com");
		call(HttpMethod.POST, "/user/warship/proof", upload(PNG), user);
		assertThat(proofRepository.findById(userId)).isPresent();

		erasureService.delete(userId);
		assertThat(proofRepository.findById(userId)).isEmpty();
	}
}
