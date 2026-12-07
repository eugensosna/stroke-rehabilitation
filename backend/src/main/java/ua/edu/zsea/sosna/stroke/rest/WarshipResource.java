package ua.edu.zsea.sosna.stroke.rest;

import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import ua.edu.zsea.sosna.stroke.model.warship.ProofInfo;
import ua.edu.zsea.sosna.stroke.model.warship.ProofUploadRequest;
import ua.edu.zsea.sosna.stroke.model.warship.WarshipStatus;
import ua.edu.zsea.sosna.stroke.service.WarshipService;

/** Warship page of the current user and the donation receipt. Contract — docs/api-profile.md. */
@RestController
@RequestMapping(value = "/api/user/warship", produces = MediaType.APPLICATION_JSON_VALUE)
@SecurityRequirement(name = "bearer-jwt")
@RequiredArgsConstructor
public class WarshipResource {

	private final WarshipService warshipService;

	@GetMapping
	@Operation(summary = "Whether the Warship page is due today, the exemption and the attached receipt")
	public ResponseEntity<WarshipStatus> status(final Authentication authentication,
			@RequestParam(required = false) final String tz) {
		return ResponseEntity.ok(warshipService.status(authentication.getName(), tz));
	}

	@PostMapping("/shown")
	@Operation(summary = "The Warship page has been shown: not again today")
	public ResponseEntity<Void> shown(final Authentication authentication) {
		warshipService.markShown(authentication.getName());
		return ResponseEntity.noContent().build();
	}

	@PostMapping(value = "/proof", consumes = MediaType.APPLICATION_JSON_VALUE)
	@Operation(summary = "Attach a donation receipt (JPG, PNG, WebP or PDF as a data URL, max 2 MB) for review")
	public ResponseEntity<ProofInfo> submitProof(final Authentication authentication,
			@RequestBody @Valid final ProofUploadRequest request) {
		return ResponseEntity.ok(warshipService.submitProof(authentication.getName(), request));
	}
}
