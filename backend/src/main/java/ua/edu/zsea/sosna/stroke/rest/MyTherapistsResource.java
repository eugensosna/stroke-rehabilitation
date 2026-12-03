package ua.edu.zsea.sosna.stroke.rest;

import java.time.LocalDate;
import java.util.List;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import ua.edu.zsea.sosna.stroke.model.therapist.InvitationInfo;
import ua.edu.zsea.sosna.stroke.model.therapist.PlanView;
import ua.edu.zsea.sosna.stroke.model.therapist.TherapistAccessRequest;
import ua.edu.zsea.sosna.stroke.model.therapist.TherapistInfo;
import ua.edu.zsea.sosna.stroke.service.ExercisePlanService;
import ua.edu.zsea.sosna.stroke.service.TherapistInvitationService;
import ua.edu.zsea.sosna.stroke.service.TherapistService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/**
 * Patient side of the specialist dashboard: who has access to the data of the current patient, invitations from
 * specialists, the plan for the day. Contract — docs/api-exercise.md.
 */
@RestController
@RequestMapping(value = "/api/v1", produces = MediaType.APPLICATION_JSON_VALUE)
@SecurityRequirement(name = "bearer-jwt")
@RequiredArgsConstructor
public class MyTherapistsResource {

	private final TherapistService therapistService;
	private final TherapistInvitationService invitationService;
	private final ExercisePlanService planService;

	@GetMapping("/patients/me/specialists")
	@Operation(summary = "Specialists to whom the current patient granted access")
	public ResponseEntity<List<TherapistInfo>> list(final Authentication authentication) {
		return ResponseEntity.ok(therapistService.myTherapists(authentication.getName()));
	}

	@PostMapping("/patients/me/specialists")
	@Operation(summary = "Grant access to the specialist with the given email")
	@ApiResponse(responseCode = "201")
	public ResponseEntity<TherapistInfo> grant(final Authentication authentication,
			@RequestBody @Valid final TherapistAccessRequest request) {
		return new ResponseEntity<>(therapistService.grantAccess(authentication.getName(), request.email()),
				HttpStatus.CREATED);
	}

	@DeleteMapping("/patients/me/specialists/{therapistId}")
	@Operation(summary = "Revoke access of the specialist")
	@ApiResponse(responseCode = "204")
	public ResponseEntity<Void> revoke(final Authentication authentication,
			@PathVariable(name = "therapistId") final Long therapistId) {
		therapistService.revokeAccess(authentication.getName(), therapistId);
		return ResponseEntity.noContent().build();
	}

	@GetMapping("/patients/me/plan")
	@Operation(summary = "Plan of the current patient for the given day")
	public ResponseEntity<PlanView> plan(final Authentication authentication,
			@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) final LocalDate date) {
		return ResponseEntity.ok(planService.myPlan(authentication.getName(), date));
	}

	@GetMapping("/invitations/{code}")
	@Operation(summary = "Who invites; 404 — the code is wrong, used or expired")
	public ResponseEntity<InvitationInfo> invitation(@PathVariable(name = "code") final String code) {
		return ResponseEntity.ok(invitationService.info(code));
	}

	@PostMapping("/invitations/{code}/accept")
	@Operation(summary = "Grant access to the specialist who created the invitation")
	@ApiResponse(responseCode = "201")
	public ResponseEntity<TherapistInfo> accept(final Authentication authentication,
			@PathVariable(name = "code") final String code) {
		return new ResponseEntity<>(invitationService.accept(authentication.getName(), code), HttpStatus.CREATED);
	}

}
