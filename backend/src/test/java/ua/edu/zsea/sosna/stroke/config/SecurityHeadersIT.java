package ua.edu.zsea.sosna.stroke.config;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatusCode;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.web.client.RestClient;

import ua.edu.zsea.sosna.stroke.StrokeApplication;

/**
 * The API sends the security headers that site scanners check for, also on plain HTTP behind a TLS proxy,
 * and never sets a cookie.
 */
@SpringBootTest(classes = StrokeApplication.class, webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class SecurityHeadersIT {

	@LocalServerPort
	private int port;

	private HttpHeaders headersOf(String path, String cookie) {
		var spec = RestClient.builder().baseUrl("http://localhost:" + port)
				.defaultStatusHandler(HttpStatusCode::isError, (req, res) -> {
				}).build().get().uri(path);
		if (cookie != null) {
			spec = spec.header(HttpHeaders.COOKIE, cookie);
		}
		return spec.exchange((req, res) -> res.getHeaders());
	}

	@Test
	void apiResponse_carriesSecurityHeaders() {
		HttpHeaders headers = headersOf("/api/auth/ping", null);

		assertThat(headers.getFirst("Strict-Transport-Security")).isEqualTo("max-age=31536000 ; includeSubDomains");
		assertThat(headers.getFirst("Referrer-Policy")).isEqualTo("strict-origin-when-cross-origin");
		assertThat(headers.getFirst("Permissions-Policy")).contains("camera=(self)");
		assertThat(headers.getFirst("Content-Security-Policy")).isEqualTo("default-src 'none'; frame-ancestors 'none'");
	}

	@Test
	void protectedApi_withStaleTokenCookie_setsNoCookie() {
		HttpHeaders headers = headersOf("/api/users/profile", "user-token=");

		assertThat(headers.get(HttpHeaders.SET_COOKIE)).isNullOrEmpty();
	}
}
