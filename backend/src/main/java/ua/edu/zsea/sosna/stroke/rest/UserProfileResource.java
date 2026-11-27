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

/** Profile and statistics of the current user. Contract — docs/api-profile.md. */
@RestController
@RequestMapping(value = "/api/user", produces = MediaType.APPLICATION_JSON_VALUE)
@SecurityRequirement(name = "bearer-jwt")
@RequiredArgsConstructor
public class UserProfileResource {

	private final ProfileService profileService;

	@GetMapping("/profile")
	@Operation(summary = "Profile of the current user")
	public ResponseEntity<ProfileResponse> getProfile(final Authentication authentication) {
		return ResponseEntity.ok(profileService.getProfile(authentication.getName()));
	}

	@PatchMapping(value = "/profile", consumes = MediaType.APPLICATION_JSON_VALUE)
	@Operation(summary = "Partial profile update (nickname, name, bio, avatar)")
	public ResponseEntity<ProfileResponse> updateProfile(final Authentication authentication,
			@RequestBody @Valid final ProfileUpdateRequest request) {
		return ResponseEntity.ok(profileService.updateProfile(authentication.getName(), request));
	}

	@GetMapping("/stats")
	@Operation(summary = "Aggregated statistics: all-time KPIs and charts for the period 7d / 30d / all")
	public ResponseEntity<StatsResponse> stats(final Authentication authentication,
			@RequestParam(defaultValue = "30d") final String period,
			@RequestParam(required = false) final String tz) {
		return ResponseEntity.ok(profileService.stats(authentication.getName(), period, tz));
	}
}
