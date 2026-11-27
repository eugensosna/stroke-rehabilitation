package ua.edu.zsea.sosna.stroke.rest;

import java.time.OffsetDateTime;
import java.util.List;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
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
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import tools.jackson.databind.JsonNode;
import ua.edu.zsea.sosna.stroke.service.ExerciseService;

/**
 * Game exercises of the current patient: series reports, calibration, settings.
 * Contract — docs/api-exercise.md. Hand landmark coordinates and images are not accepted.
 */
@RestController
@RequestMapping(value = "/api", produces = MediaType.APPLICATION_JSON_VALUE)
@SecurityRequirement(name = "bearer-jwt")
public class ExerciseResource {

	private final ExerciseService exerciseService;

	public ExerciseResource(final ExerciseService exerciseService) {
		this.exerciseService = exerciseService;
	}

	@PostMapping("/exercise-series")
	@Operation(summary = "Save a series report (table 2.2)")
	@ApiResponse(responseCode = "201")
	public ResponseEntity<JsonNode> saveSeries(final Authentication authentication,
			@RequestBody final JsonNode body) {
		return new ResponseEntity<>(exerciseService.saveSeries(authentication.getName(), body), HttpStatus.CREATED);
	}

	@GetMapping("/exercise-series/my")
	@Operation(summary = "Series of the current patient, from newest to oldest")
	public ResponseEntity<List<JsonNode>> mySeries(final Authentication authentication,
			@RequestParam(required = false) final Integer limit,
			@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) final OffsetDateTime from) {
		return ResponseEntity.ok(exerciseService.mySeries(authentication.getName(), limit, from));
	}

	@PostMapping("/calibrations")
	@Operation(summary = "Save a calibration result (new history record)")
	@ApiResponse(responseCode = "201")
	public ResponseEntity<JsonNode> saveCalibration(final Authentication authentication,
			@RequestBody final JsonNode body) {
		return new ResponseEntity<>(exerciseService.saveCalibration(authentication.getName(), body),
				HttpStatus.CREATED);
	}

	@GetMapping("/calibrations/latest")
	@Operation(summary = "Latest calibration; 404 if there has been none")
	public ResponseEntity<JsonNode> latestCalibration(final Authentication authentication) {
		return ResponseEntity.ok(exerciseService.latestCalibration(authentication.getName()));
	}

	@GetMapping("/exercise-settings/my")
	@Operation(summary = "Exercise settings from the specialist; 404 — defaults are used")
	public ResponseEntity<JsonNode> mySettings(final Authentication authentication) {
		return ResponseEntity.ok(exerciseService.mySettings(authentication.getName()));
	}

}
