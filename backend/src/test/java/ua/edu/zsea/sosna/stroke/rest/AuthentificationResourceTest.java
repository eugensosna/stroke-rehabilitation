package ua.edu.zsea.sosna.stroke.rest;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.boot.health.actuate.endpoint.HealthEndpoint;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import com.fasterxml.jackson.databind.ObjectMapper;

import ua.edu.zsea.sosna.stroke.model.auth.AuthResponse;
import ua.edu.zsea.sosna.stroke.model.auth.UserApiRegisterRequest;
import ua.edu.zsea.sosna.stroke.model.auth.UserLoginRequest;
import ua.edu.zsea.sosna.stroke.service.auth.GoogleTokenVerifier;
import ua.edu.zsea.sosna.stroke.service.auth.UserService;
import ua.edu.zsea.sosna.stroke.service.auth.jwtService;

@WebMvcTest(controllers = AuthentificationResource.class)
@EnableAutoConfiguration
@AutoConfigureMockMvc(addFilters = false)
class AuthentificationResourceTest {

	@Autowired
	private MockMvc mockMvc;

	private final ObjectMapper objectMapper = new ObjectMapper();

	@MockitoBean
	private jwtService jwtService;

	@MockitoBean
	private HealthEndpoint healthEndpoint;

	@MockitoBean
	private UserService userService;

	@MockitoBean
	private GoogleTokenVerifier googleTokenVerifier;

	@Test
	void googleConfig_returnsClientId() throws Exception {
		when(googleTokenVerifier.getClientId()).thenReturn("client-123.apps.googleusercontent.com");
		mockMvc.perform(get("/api/auth/google/config")).andExpect(status().isOk())
				.andExpect(jsonPath("$.clientId").value("client-123.apps.googleusercontent.com"));
	}

	@Test
	void googleLogin_returnsAuthResponse() throws Exception {
		when(userService.loginWithGoogle("id-token", false))
				.thenReturn(AuthResponse.builder().accessToken("a").refreshToken("r").expiresIn(600L).build());
		mockMvc.perform(post("/api/auth/google").contentType(MediaType.APPLICATION_JSON)
				.content("{\"credential\":\"id-token\"}")).andExpect(status().isOk())
				.andExpect(jsonPath("$.accessToken").value("a"));
	}

	@Test
	void googleLogin_rejectsBlankCredential() throws Exception {
		mockMvc.perform(post("/api/auth/google").contentType(MediaType.APPLICATION_JSON).content("{\"credential\":\"\"}"))
				.andExpect(status().isBadRequest());
	}

	@Test
	void get_returnsOk() throws Exception {
		mockMvc.perform(get("/api/auth")).andExpect(status().isOk()).andExpect(content().string("ok"));
	}

	@Test
	void testGet_returnsOk() throws Exception {
		mockMvc.perform(get("/api/auth/test")).andExpect(status().isOk()).andExpect(content().string("ok"));
	}


	@Test
	void login_returnsAuthResponse() throws Exception {
		when(userService.login(any(UserLoginRequest.class))).thenReturn(AuthResponse.of("access", "refresh", 123L));

		mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(new UserLoginRequest("u@example.com", "pw", null))))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.accessToken").value("access"))
				.andExpect(jsonPath("$.refreshToken").value("refresh"));

		verify(userService).login(any(UserLoginRequest.class));
	}

	@Test
	void register_returnsAuthResponseWithoutCookie() throws Exception {
		when(userService.register(any(UserApiRegisterRequest.class)))
				.thenReturn(AuthResponse.of("access", "refresh", 123L));

		mockMvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON).content(
				objectMapper.writeValueAsString(new UserApiRegisterRequest("User User", "u@example.com", "password", true))))
				.andExpect(status().isOk())
				.andExpect(header().doesNotExist(HttpHeaders.SET_COOKIE))
				.andExpect(jsonPath("$.accessToken").value("access"))
				.andExpect(jsonPath("$.refreshToken").value("refresh"));

		verify(userService).register(any(UserApiRegisterRequest.class));
	}

	@Test
	void register_rejectsInvalidEmail() throws Exception {
		mockMvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON).content(
				objectMapper.writeValueAsString(new UserApiRegisterRequest("User User", "not-an-email", "password", true))))
				.andExpect(status().isBadRequest());
	}

	@Test
	void register_rejectsMissingPrivacyConsent() throws Exception {
		mockMvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON).content(
				objectMapper.writeValueAsString(new UserApiRegisterRequest("User User", "u@example.com", "password", false))))
				.andExpect(status().isBadRequest());
		mockMvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
				.content("{\"fullname\":\"User\",\"email\":\"u@example.com\",\"password\":\"password\"}"))
				.andExpect(status().isBadRequest());
	}

	@Test
	void googleLogin_passesPrivacyConsent() throws Exception {
		when(userService.loginWithGoogle("id-token", true))
				.thenReturn(AuthResponse.builder().accessToken("a").refreshToken("r").expiresIn(600L).build());
		mockMvc.perform(post("/api/auth/google").contentType(MediaType.APPLICATION_JSON)
				.content("{\"credential\":\"id-token\",\"acceptPrivacy\":true}")).andExpect(status().isOk());
		verify(userService).loginWithGoogle("id-token", true);
	}

	@Test
	void refreshToken_readsTokenFromJsonBody() throws Exception {
		when(userService.refreshToken("refresh-1")).thenReturn(AuthResponse.of("access2", "refresh2", 123L));

		mockMvc.perform(post("/api/auth/refreshToken").contentType(MediaType.APPLICATION_JSON)
				.content("{\"refreshToken\":\"refresh-1\"}")).andExpect(status().isOk())
				.andExpect(jsonPath("$.accessToken").value("access2"));
	}
}
