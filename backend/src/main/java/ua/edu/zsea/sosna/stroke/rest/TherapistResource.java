package ua.edu.zsea.sosna.stroke.rest;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import ua.edu.zsea.sosna.stroke.model.therapist.Invitation;
import ua.edu.zsea.sosna.stroke.model.therapist.PatientSummary;
import ua.edu.zsea.sosna.stroke.model.therapist.PlanRequest;
import ua.edu.zsea.sosna.stroke.model.therapist.PlanView;
import ua.edu.zsea.sosna.stroke.service.ExercisePlanService;
import ua.edu.zsea.sosna.stroke.service.TherapistInvitationService;
import ua.edu.zsea.sosna.stroke.service.TherapistService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import tools.jackson.databind.JsonNode;

/** Specialist dashboard (role SPECIALIST). Contract — docs/api-exercise.md. */
@RestController
@RequestMapping(value = "/api/v1", produces = MediaType.APPLICATION_JSON_VALUE)
@SecurityRequirement(name = "bearer-jwt")
@RequiredArgsConstructor
public class TherapistResource {

	private final TherapistService therapistService;
	private final TherapistInvitationService invitationService;
	private final ExercisePlanService planService;

	@GetMapping("/specialists/patients")
	@Operation(summary = "Patients who granted access to the specialist")
	public ResponseEntity<List<PatientSummary>> patients(final Authentication authentication,
			@RequestParam(required = false) final String tz) {
		return ResponseEntity.ok(therapistService.patients(authentication.getName(), tz));
	}

	@GetMapping("/specialists/patients/{id}")
	@Operation(summary = "Summary of one patient")
	public ResponseEntity<PatientSummary> patient(final Authentication authentication,
			@PathVariable(name = "id") final Long id, @RequestParam(required = false) final String tz) {
		return ResponseEntity.ok(therapistService.patient(authentication.getName(), id, tz));
	}

	@PostMapping("/specialists/invitations")
	@Operation(summary = "Create a temporary single-use invitation code for a patient")
	@ApiResponse(responseCode = "201")
	public ResponseEntity<Invitation> invite(final Authentication authentication) {
		return new ResponseEntity<>(invitationService.create(authentication.getName()), HttpStatus.CREATED);
	}

	@GetMapping("/patients/{id}/sessions")
	@Operation(summary = "Series reports of the patient, from newest to oldest")
	public ResponseEntity<List<JsonNode>> sessions(final Authentication authentication,
			@PathVariable(name = "id") final Long id,
			@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) final OffsetDateTime from,
			@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) final OffsetDateTime to,
			@RequestParam(required = false) final String exercise) {
		return ResponseEntity.ok(therapistService.series(authentication.getName(), id, from, to, exercise));
	}

	@GetMapping("/patients/{id}/calibrations")
	@Operation(summary = "Calibration history of the patient, from oldest to newest")
	public ResponseEntity<List<JsonNode>> calibrations(final Authentication authentication,
			@PathVariable(name = "id") final Long id) {
		return ResponseEntity.ok(therapistService.calibrations(authentication.getName(), id));
	}

	@GetMapping("/patients/{id}/exercise-configs")
	@Operation(summary = "Exercise settings of the patient; 404 — defaults are used")
	public ResponseEntity<JsonNode> configs(final Authentication authentication,
			@PathVariable(name = "id") final Long id) {
		return ResponseEntity.ok(therapistService.settings(authentication.getName(), id));
	}

	@PutMapping("/patients/{id}/exercise-configs")
	@Operation(summary = "Set the exercise settings of the patient")
	public ResponseEntity<JsonNode> saveConfigs(final Authentication authentication,
			@PathVariable(name = "id") final Long id, @RequestBody final JsonNode body) {
		return ResponseEntity.ok(therapistService.saveSettings(authentication.getName(), id, body));
	}

	@GetMapping("/patients/{id}/plan")
	@Operation(summary = "Plan in force on the given day")
	public ResponseEntity<PlanView> plan(final Authentication authentication, @PathVariable(name = "id") final Long id,
			@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) final LocalDate date) {
		therapistService.requireAccess(authentication.getName(), id);
		return ResponseEntity.ok(planService.inForce(id, date));
	}

	@PutMapping("/patients/{id}/plan")
	@Operation(summary = "Set the plan from the given day (today or later) until the next plan")
	public ResponseEntity<PlanView> savePlan(final Authentication authentication,
			@PathVariable(name = "id") final Long id, @RequestParam(required = false) final String tz,
			@RequestBody @Valid final PlanRequest body) {
		therapistService.requireAccess(authentication.getName(), id);
		return ResponseEntity.ok(planService.save(id, body, tz));
	}

}
