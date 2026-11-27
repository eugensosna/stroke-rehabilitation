package ua.edu.zsea.sosna.stroke.rest;

import java.time.LocalDate;

import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import ua.edu.zsea.sosna.stroke.model.privacy.DeletionRequest;
import ua.edu.zsea.sosna.stroke.model.privacy.PrivacyStatusResponse;
import ua.edu.zsea.sosna.stroke.service.privacy.PrivacyService;
import ua.edu.zsea.sosna.stroke.util.Messages;

/** Права суб'єкта даних (GDPR, ст. 15–20) для поточного користувача. Контракт — docs/api-privacy.md. */
@RestController
@RequestMapping(value = "/api/user/me", produces = MediaType.APPLICATION_JSON_VALUE)
@SecurityRequirement(name = "bearer-jwt")
@RequiredArgsConstructor
public class PrivacyResource {

	private final PrivacyService privacyService;

	@GetMapping("/privacy")
	@Operation(summary = "Стан згоди з Політикою конфіденційності і запиту на видалення")
	public ResponseEntity<PrivacyStatusResponse> status(final Authentication authentication) {
		return ResponseEntity.ok(privacyService.status(authentication.getName()));
	}

	@PostMapping("/privacy/consent")
	@Operation(summary = "Погодитися з поточною версією Політики конфіденційності")
	public ResponseEntity<PrivacyStatusResponse> acceptPolicy(final Authentication authentication) {
		return ResponseEntity.ok(privacyService.acceptPolicy(authentication.getName()));
	}

	@GetMapping(value = "/export", produces = { MediaType.APPLICATION_JSON_VALUE, "application/zip" })
	@Operation(summary = "Експорт усіх персональних даних: format=json або csv (ZIP-архів CSV-файлів)")
	public ResponseEntity<byte[]> export(final Authentication authentication,
			@RequestParam(defaultValue = "json") final String format) {
		String base = "my-data-" + LocalDate.now();
		return switch (format.toLowerCase()) {
		case "json" -> file(privacyService.exportJson(authentication.getName()), MediaType.APPLICATION_JSON,
				base + ".json");
		case "csv" -> file(privacyService.exportCsv(authentication.getName()), MediaType.parseMediaType("application/zip"),
				base + "-csv.zip");
		default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST, Messages.get("error.privacy.format"));
		};
	}

	@PostMapping(value = "/deletion-request", consumes = MediaType.APPLICATION_JSON_VALUE)
	@Operation(summary = "Запит на видалення акаунта та всіх персональних даних")
	public ResponseEntity<PrivacyStatusResponse> requestDeletion(final Authentication authentication,
			@RequestBody @Valid final DeletionRequest request) {
		PrivacyStatusResponse status = privacyService.requestDeletion(authentication.getName(), request);
		// null — акаунт уже видалено (пільговий строк 0)
		return status == null ? ResponseEntity.noContent().build() : ResponseEntity.accepted().body(status);
	}

	@DeleteMapping("/deletion-request")
	@Operation(summary = "Скасувати запит на видалення акаунта")
	public ResponseEntity<PrivacyStatusResponse> cancelDeletion(final Authentication authentication) {
		return ResponseEntity.ok(privacyService.cancelDeletion(authentication.getName()));
	}

	private static ResponseEntity<byte[]> file(byte[] body, MediaType type, String filename) {
		return ResponseEntity.ok().contentType(type).cacheControl(CacheControl.noStore())
				.header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(filename).build().toString())
				.body(body);
	}
}
