package ua.edu.zsea.sosna.stroke.service.privacy;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import ua.edu.zsea.sosna.stroke.domain.User;

/** Training results are health data (GDPR Art. 9): nothing is stored until the user has given explicit consent. */
public final class ConsentGuard {

	/** Reason of the 428 response when consent to the Privacy Policy is missing */
	public static final String PRIVACY_CONSENT_REQUIRED = "PRIVACY_CONSENT_REQUIRED";

	private ConsentGuard() {
	}

	/** 428 if the user has never given consent; consent to an earlier policy version is enough */
	public static void requireConsent(final User user) {
		if (user.getPrivacyAcceptedAt() == null) {
			throw new ResponseStatusException(HttpStatus.PRECONDITION_REQUIRED, PRIVACY_CONSENT_REQUIRED);
		}
	}

}
