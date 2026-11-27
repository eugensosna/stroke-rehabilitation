package ua.edu.zsea.sosna.stroke.model.privacy;

import java.time.OffsetDateTime;

/**
 * Consent and deletion request status of the current user (GET /api/user/me/privacy).
 *
 * @param consentUpToDate   the user has accepted the current Privacy Policy version
 * @param deletionScheduledAt when the account will be deleted (null — no request)
 */
public record PrivacyStatusResponse(OffsetDateTime privacyAcceptedAt, String privacyPolicyVersion,
		String currentPolicyVersion, boolean consentUpToDate, OffsetDateTime deletionRequestedAt,
		OffsetDateTime deletionScheduledAt, int deletionGraceDays, int inactiveUserDays, String inactiveAction) {
}
