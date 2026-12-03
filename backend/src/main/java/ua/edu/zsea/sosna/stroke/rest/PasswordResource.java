package ua.edu.zsea.sosna.stroke.rest;

import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import ua.edu.zsea.sosna.stroke.model.auth.AuthResponse;
import ua.edu.zsea.sosna.stroke.model.auth.PasswordChangeRequest;
import ua.edu.zsea.sosna.stroke.service.auth.UserService;

@RestController
@RequestMapping(value = "/api/user/me", produces = MediaType.APPLICATION_JSON_VALUE)
@SecurityRequirement(name = "bearer-jwt")
@RequiredArgsConstructor
public class PasswordResource {

	private final UserService userService;

	@PutMapping(value = "/password", consumes = MediaType.APPLICATION_JSON_VALUE)
	@Operation(summary = "Change the current user's password; returns new tokens, the other sessions are ended")
	public ResponseEntity<AuthResponse> changePassword(final Authentication authentication,
			@RequestBody @Valid final PasswordChangeRequest request) {
		return ResponseEntity.ok(userService.changePassword(authentication.getName(), request));
	}

}
