package ua.edu.zsea.sosna.stroke.rest;

import java.util.List;

import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import lombok.RequiredArgsConstructor;
import ua.edu.zsea.sosna.stroke.model.warship.AdminDonationProof;
import ua.edu.zsea.sosna.stroke.model.warship.ExemptRequest;
import ua.edu.zsea.sosna.stroke.model.warship.ProofFile;
import ua.edu.zsea.sosna.stroke.service.WarshipService;

/**
 * Administrator: donation receipts and the Warship exemption. Under /api/users, which the security
 * configuration allows to administrators only.
 */
@RestController
@RequestMapping(value = "/api/users", produces = MediaType.APPLICATION_JSON_VALUE)
@SecurityRequirement(name = "bearer-jwt")
@PreAuthorize("hasAuthority('ADMIN')")
@RequiredArgsConstructor
public class AdminWarshipResource {

	private final WarshipService warshipService;

	@GetMapping("/donation-proofs")
	@Operation(summary = "Receipts waiting for review, oldest first")
	public ResponseEntity<List<AdminDonationProof>> pending() {
		return ResponseEntity.ok(warshipService.pending());
	}

	@GetMapping("/donation-proofs/{userId}/file")
	@Operation(summary = "The receipt file (data URL) of a receipt waiting for review")
	public ResponseEntity<ProofFile> file(@PathVariable final Long userId) {
		return ResponseEntity.ok(warshipService.file(userId));
	}

	@PostMapping("/donation-proofs/{userId}/approve")
	@Operation(summary = "Accept the receipt: the user plays without the Warship page; the file is deleted")
	public ResponseEntity<Void> approve(@PathVariable final Long userId) {
		warshipService.decide(userId, true);
		return ResponseEntity.noContent().build();
	}

	@PostMapping("/donation-proofs/{userId}/reject")
	@Operation(summary = "Reject the receipt; the file is deleted and the user may attach another one")
	public ResponseEntity<Void> reject(@PathVariable final Long userId) {
		warshipService.decide(userId, false);
		return ResponseEntity.noContent().build();
	}

	@PutMapping(value = "/{id}/warship-exempt", consumes = MediaType.APPLICATION_JSON_VALUE)
	@Operation(summary = "Let the user play without the Warship page, or take that back")
	public ResponseEntity<Void> setExempt(@PathVariable final Long id, @RequestBody final ExemptRequest request) {
		warshipService.setExempt(id, request.exempt());
		return ResponseEntity.noContent().build();
	}
}
