package ua.edu.zsea.sosna.stroke.rest;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import ua.edu.zsea.sosna.stroke.config.I18nConfig;
import ua.edu.zsea.sosna.stroke.model.profile.ProfileResponse;
import ua.edu.zsea.sosna.stroke.model.profile.ProfileUpdateRequest;
import ua.edu.zsea.sosna.stroke.model.profile.StatsResponse;
import ua.edu.zsea.sosna.stroke.service.ProfileService;
import ua.edu.zsea.sosna.stroke.service.auth.jwtService;

@WebMvcTest(controllers = UserProfileResource.class)
@AutoConfigureMockMvc(addFilters = false)
@Import(I18nConfig.class)
class UserProfileResourceTest {

	private static final String EMAIL = "u@example.com";

	@Autowired
	private MockMvc mockMvc;

	@MockitoBean
	private ProfileService profileService;

	@MockitoBean
	private jwtService jwtService;

	private final UsernamePasswordAuthenticationToken principal = new UsernamePasswordAuthenticationToken(EMAIL,
			null, List.of());

	private static ProfileResponse profile(String name) {
		return new ProfileResponse(7L, EMAIL, name, "Test User", null, "preset:fox", "LOCAL", true, "PATIENT", null,
				new ProfileResponse.Rank(1, "Новачок", 0, 60, 0));
	}

	@Test
	void getProfile_usesAuthenticatedUser() throws Exception {
		when(profileService.getProfile(EMAIL)).thenReturn(profile("nick"));

		mockMvc.perform(get("/api/user/profile").principal(principal)).andExpect(status().isOk())
				.andExpect(jsonPath("$.name").value("nick")).andExpect(jsonPath("$.rank.title").value("Новачок"));
	}

	@Test
	void patchProfile_validatesNickname() throws Exception {
		mockMvc.perform(patch("/api/user/profile").principal(principal).contentType(MediaType.APPLICATION_JSON)
				.content("{\"name\":\"ab\"}")).andExpect(status().isBadRequest());
		mockMvc.perform(patch("/api/user/profile").principal(principal).contentType(MediaType.APPLICATION_JSON)
				.content("{\"name\":\"<script>\"}")).andExpect(status().isBadRequest());
		verify(profileService, never()).updateProfile(any(), any());

		when(profileService.updateProfile(eq(EMAIL), any(ProfileUpdateRequest.class))).thenReturn(profile("new_nick"));
		mockMvc.perform(patch("/api/user/profile").principal(principal).contentType(MediaType.APPLICATION_JSON)
				.content("{\"name\":\"new_nick\",\"bio\":\"hi\"}")).andExpect(status().isOk())
				.andExpect(jsonPath("$.name").value("new_nick"));
	}

	@Test
	void validationMessage_followsAcceptLanguage() throws Exception {
		final String body = "{\"name\":\"ab\"}";
		mockMvc.perform(patch("/api/user/profile").principal(principal).contentType(MediaType.APPLICATION_JSON)
				.header(HttpHeaders.ACCEPT_LANGUAGE, "uk-UA,uk;q=0.9").content(body)).andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.fieldErrors[0].message").value("Нікнейм має містити від 3 до 30 символів"));
		mockMvc.perform(patch("/api/user/profile").principal(principal).contentType(MediaType.APPLICATION_JSON)
				.header(HttpHeaders.ACCEPT_LANGUAGE, "en").content(body)).andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.fieldErrors[0].message").value("Nickname must be between 3 and 30 characters"));
		// no header — German (the default)
		mockMvc.perform(patch("/api/user/profile").principal(principal).contentType(MediaType.APPLICATION_JSON)
				.content(body)).andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.fieldErrors[0].message").value("Der Spitzname muss zwischen 3 und 30 Zeichen lang sein"));
	}

	@Test
	void stats_passesPeriodAndTimezone() throws Exception {
		var stats = new StatsResponse("7d", "Europe/Kyiv", LocalDate.parse("2026-11-08"), LocalDate.parse("2026-11-14"),
				new StatsResponse.Totals(0, 0, 0, 0, 0, 0, 0, null), new StatsResponse.Summary(0, 0, 0, 0, 0, null),
				List.of(), List.of(), List.of());
		when(profileService.stats(EMAIL, "7d", "Europe/Kyiv")).thenReturn(stats);

		mockMvc.perform(get("/api/user/stats").param("period", "7d").param("tz", "Europe/Kyiv").principal(principal))
				.andExpect(status().isOk()).andExpect(jsonPath("$.period").value("7d"))
				.andExpect(jsonPath("$.from").value("2026-11-08"));
	}
}
