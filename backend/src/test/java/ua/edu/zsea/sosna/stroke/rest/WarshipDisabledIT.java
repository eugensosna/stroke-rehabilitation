package ua.edu.zsea.sosna.stroke.rest;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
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

/** Server setting stroke.warship.enabled=false: the Warship page is never due (docs/api-profile.md) */
@SpringBootTest(classes = StrokeApplication.class, webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
		properties = "stroke.warship.enabled=false")
@ActiveProfiles("test")
class WarshipDisabledIT {

	@LocalServerPort
	private int port;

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

	@Test
	void publicConfig_reportsDisabled() {
		final Result r = call(HttpMethod.GET, "/public/warship", null, null);
		assertThat(r.status()).isEqualTo(200);
		assertThat(json.parseMap(r.body())).containsEntry("enabled", false);
	}

	@Test
	void status_neverDue() {
		final Result reg = call(HttpMethod.POST, "/auth/register",
				"{\"fullname\":\"Name wsoff\",\"email\":\"wsoff@example.com\",\"password\":\"secret123\",\"acceptPrivacy\":true}",
				null);
		assertThat(reg.status()).isEqualTo(200);
		final String token = (String) json.parseMap(reg.body()).get("accessToken");

		final Result r = call(HttpMethod.GET, "/user/warship?tz=Europe/Kyiv", null, token);
		assertThat(r.status()).isEqualTo(200);
		final Map<String, Object> status = json.parseMap(r.body());
		assertThat(status).containsEntry("enabled", false).containsEntry("exempt", false)
				.containsEntry("showToday", false);
	}
}
