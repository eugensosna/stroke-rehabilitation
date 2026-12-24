package ua.edu.zsea.sosna.stroke.rest;

import java.util.Map;

import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import lombok.RequiredArgsConstructor;
import ua.edu.zsea.sosna.stroke.service.WarshipService;

/**
 * Whether the Warship page is switched on on this server. Public: guests have no account, so the frontend asks
 * here before it redirects them. Contract — docs/api-profile.md.
 */
@RestController
@RequestMapping(value = "/api/public/warship", produces = MediaType.APPLICATION_JSON_VALUE)
@RequiredArgsConstructor
public class PublicWarshipResource {

	private final WarshipService warshipService;

	@GetMapping
	@Operation(summary = "Whether the Warship page is switched on (stroke.warship.enabled)")
	public ResponseEntity<Map<String, Boolean>> config() {
		return ResponseEntity.ok(Map.of("enabled", warshipService.isEnabled()));
	}
}
