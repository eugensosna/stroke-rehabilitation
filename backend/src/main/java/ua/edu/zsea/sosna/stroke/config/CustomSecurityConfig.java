package ua.edu.zsea.sosna.stroke.config;

import java.util.Arrays;
import java.util.List;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.header.writers.DelegatingRequestMatcherHeaderWriter;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter.ReferrerPolicy;
import org.springframework.security.web.header.writers.StaticHeadersWriter;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.AnyRequestMatcher;
import org.springframework.security.web.util.matcher.OrRequestMatcher;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import lombok.extern.slf4j.Slf4j;

@Configuration
@EnableWebSecurity
@Slf4j
public class CustomSecurityConfig {
	/** Same browser features as the frontend's nginx policy: only the camera is used by the app itself */
	private static final String PERMISSIONS_POLICY = "camera=(self), microphone=(), geolocation=(), payment=(), usb=()";

	private final JwtAuthenticationFilter jwtAuthenticationFilter;

	public CustomSecurityConfig(JwtAuthenticationFilter jwtAuthenticationFilter) {
		this.jwtAuthenticationFilter = jwtAuthenticationFilter;
	}

	@Value("${stroke.cors.allowed-origins}")
	String corsAllowesOrigins;

	@Bean
	public PasswordEncoder passwordEncoder() {
		return PasswordEncoderFactories.createDelegatingPasswordEncoder();
	}

	@Bean
	public AuthenticationManager authenticationManager(AuthenticationConfiguration configuration) throws Exception {
		return configuration.getAuthenticationManager();
	}

	@Bean
	public SecurityFilterChain securityFilterChain(final HttpSecurity http) throws Exception {
		return http.sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
				.cors(cors -> cors.configurationSource(corsConfigurationSource())).authorizeHttpRequests(authz -> {
					// Public API endpoints
					authz.requestMatchers(HttpMethod.OPTIONS, "/**").permitAll();
					authz.requestMatchers("/api/auth/**").permitAll();
					authz.requestMatchers("/api/auth/ping").permitAll();
					// server settings the frontend needs before sign-in (guests)
					authz.requestMatchers(HttpMethod.GET, "/api/public/**").permitAll();
					// WebSocket of the fallback mode: the token is checked with the first message
					authz.requestMatchers("/ws/**").permitAll();

					// Authenticated API endpoints
					// managing other users' accounts — administrators only (@PreAuthorize has no effect without @EnableMethodSecurity)
					authz.requestMatchers("/api/users/profile").authenticated();
					authz.requestMatchers("/api/users/**", "/api/users").hasAuthority("ADMIN");
					// generic CRUD over the records of all users; patients save their games through /api/game-sessions
					authz.requestMatchers("/api/games/**", "/api/games", "/api/gameStatss/**", "/api/gameStatss")
							.hasAuthority("ADMIN");
					// specialist dashboard; access to a particular patient is checked by TherapistService
					authz.requestMatchers("/api/v1/specialists/**").hasAuthority("SPECIALIST");
					authz.requestMatchers("/api/v1/patients/me/**").authenticated();
					authz.requestMatchers("/api/v1/patients/**").hasAuthority("SPECIALIST");
					authz.requestMatchers("/api/**").authenticated();
					authz.requestMatchers("/actuator/health/ping").permitAll();
					authz.requestMatchers("/actuator/**").authenticated();

					// Static resources & SPA - permit everything else
					// (index.html, favicon.ico, /assets/**, /images/**, SPA forward routes,
					// swagger, actuator)
					authz.anyRequest().permitAll();
				}).csrf(csrf -> csrf.disable())
				.headers(headers -> headers
						// sent on every response, also when TLS is terminated by the reverse proxy
						.httpStrictTransportSecurity(hsts -> hsts.includeSubDomains(true).maxAgeInSeconds(31_536_000)
								.requestMatcher(AnyRequestMatcher.INSTANCE))
						.referrerPolicy(referrer -> referrer.policy(ReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN))
						.addHeaderWriter(new StaticHeadersWriter("Permissions-Policy", PERMISSIONS_POLICY))
						// JSON endpoints never render content; the SPA's own policy is set by the frontend server
						.addHeaderWriter(new DelegatingRequestMatcherHeaderWriter(
								new OrRequestMatcher(PathPatternRequestMatcher.withDefaults().matcher("/api/**"),
										PathPatternRequestMatcher.withDefaults().matcher("/actuator/**")),
								new StaticHeadersWriter("Content-Security-Policy",
										"default-src 'none'; frame-ancestors 'none'"))))
				// no token or an expired token -> 401, so the frontend can refresh the token
				.exceptionHandling(ex -> ex.authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))
				.addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class).build();
	}

	@Bean
	public CorsConfigurationSource corsConfigurationSource() {
		String corsToSet = "*";
		if (corsAllowesOrigins != null && !corsAllowesOrigins.isBlank()) {
			corsToSet = corsAllowesOrigins.replace("\"", "").trim();
		}

		List<String> corsList = Arrays.stream(corsToSet.split(",")).map(t -> t.trim()).toList();
		if (corsList.size() == 0) {
			corsList.add(corsToSet);
		}

		log.info("set cors to '{}'", corsList.toString());
		corsList.forEach(t -> log.info("set cors to '{}'", t));
		CorsConfiguration configuration = new CorsConfiguration();
		configuration.setAllowedOrigins(corsList);
		configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"));
		configuration.setAllowedHeaders(List.of("Authorization", "Content-Type", "X-Requested-With", "Accept"));
		configuration.setAllowCredentials(true);
		UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
		source.registerCorsConfiguration("/**", configuration);
		log.info("cors set for domain {}", corsToSet);
		return source;
	}
}