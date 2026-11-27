package ua.edu.zsea.sosna.stroke.service.privacy;

import java.time.OffsetDateTime;

import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import lombok.RequiredArgsConstructor;
import ua.edu.zsea.sosna.stroke.config.PrivacyProperties;
import ua.edu.zsea.sosna.stroke.domain.User;
import ua.edu.zsea.sosna.stroke.model.AuthProvider;
import ua.edu.zsea.sosna.stroke.model.privacy.DeletionRequest;
import ua.edu.zsea.sosna.stroke.model.privacy.PrivacyStatusResponse;
import ua.edu.zsea.sosna.stroke.repos.UserRepository;
import ua.edu.zsea.sosna.stroke.util.Messages;
import ua.edu.zsea.sosna.stroke.util.NotFoundException;

/** Data subject rights (DSAR) for the current user: consent status, export, deletion request. */
@Service
@RequiredArgsConstructor
public class PrivacyService {

	private final UserRepository userRepository;
	private final PrivacyProperties properties;
	private final PasswordEncoder passwordEncoder;
	private final AccountErasureService erasureService;
	private final DataExportService exportService;

	@Transactional(readOnly = true)
	public PrivacyStatusResponse status(String email) {
		return toStatus(user(email));
	}

	/** Renewed consent to the current Policy version (after it was updated) */
	@Transactional
	public PrivacyStatusResponse acceptPolicy(String email) {
		User user = user(email);
		user.setPrivacyAcceptedAt(OffsetDateTime.now());
		user.setPrivacyPolicyVersion(properties.getPolicyVersion());
		return toStatus(userRepository.save(user));
	}

	@Transactional(readOnly = true)
	public byte[] exportJson(String email) {
		return exportService.exportJson(user(email));
	}

	@Transactional(readOnly = true)
	public byte[] exportCsv(String email) {
		return exportService.exportCsvZip(user(email));
	}

	/**
	 * Deletion request. With a grace period of 0 the account is deleted immediately (returns null), otherwise it is marked
	 * and deleted by the scheduled job {@link RetentionService}.
	 */
	@Transactional
	public PrivacyStatusResponse requestDeletion(String email, DeletionRequest request) {
		User user = user(email);
		if (user.getAuthProvider() != AuthProvider.GOOGLE
				&& (request.password() == null || !passwordEncoder.matches(request.password(), user.getPassword()))) {
			throw new ResponseStatusException(HttpStatus.FORBIDDEN, Messages.get("error.privacy.wrongPassword"));
		}
		if (properties.getDeletionGraceDays() <= 0) {
			erasureService.delete(user.getId());
			return null;
		}
		if (user.getDeletionRequestedAt() == null) {
			user.setDeletionRequestedAt(OffsetDateTime.now());
		}
		return toStatus(userRepository.save(user));
	}

	@Transactional
	public PrivacyStatusResponse cancelDeletion(String email) {
		User user = user(email);
		user.setDeletionRequestedAt(null);
		return toStatus(userRepository.save(user));
	}

	private PrivacyStatusResponse toStatus(User user) {
		String current = properties.getPolicyVersion();
		OffsetDateTime requested = user.getDeletionRequestedAt();
		var retention = properties.getRetention();
		return new PrivacyStatusResponse(user.getPrivacyAcceptedAt(), user.getPrivacyPolicyVersion(), current,
				user.getPrivacyAcceptedAt() != null && current.equals(user.getPrivacyPolicyVersion()), requested,
				requested == null ? null : requested.plusDays(properties.getDeletionGraceDays()),
				properties.getDeletionGraceDays(), retention.getInactiveUserDays(), retention.getInactiveAction().name());
	}

	private User user(String email) {
		return userRepository.findByEmail(email).orElseThrow(() -> new NotFoundException(Messages.get("error.notFound.user")));
	}
}
