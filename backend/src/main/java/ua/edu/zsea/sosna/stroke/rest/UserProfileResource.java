package ua.edu.zsea.sosna.stroke.rest;

import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import ua.edu.zsea.sosna.stroke.model.profile.ProfileResponse;
import ua.edu.zsea.sosna.stroke.model.profile.ProfileUpdateRequest;
import ua.edu.zsea.sosna.stroke.model.profile.StatsResponse;
import ua.edu.zsea.sosna.stroke.service.ProfileService;

/** Профіль і статистика поточного користувача. Контракт — docs/api-profile.md. */
@RestController
@RequestMapping(value = "/api/user", produces = MediaType.APPLICATION_JSON_VALUE)
@SecurityRequirement(name = "bearer-jwt")
@RequiredArgsConstructor
public class UserProfileResource {

	private final ProfileService profileService;

	@GetMapping("/profile")
	@Operation(summary = "Профіль поточного користувача")
	public ResponseEntity<ProfileResponse> getProfile(final Authentication authentication) {
		return ResponseEntity.ok(profileService.getProfile(authentication.getName()));
	}

	@PatchMapping(value = "/profile", consumes = MediaType.APPLICATION_JSON_VALUE)
	@Operation(summary = "Часткове оновлення профілю (нікнейм, ім'я, bio, аватар)")
	public ResponseEntity<ProfileResponse> updateProfile(final Authentication authentication,
			@RequestBody @Valid final ProfileUpdateRequest request) {
		return ResponseEntity.ok(profileService.updateProfile(authentication.getName(), request));
	}

	@GetMapping("/stats")
	@Operation(summary = "Зведена статистика: KPI за весь час і графіки за період 7d / 30d / all")
	public ResponseEntity<StatsResponse> stats(final Authentication authentication,
			@RequestParam(defaultValue = "30d") final String period,
			@RequestParam(required = false) final String tz) {
		return ResponseEntity.ok(profileService.stats(authentication.getName(), period, tz));
	}
}
