package ua.edu.zsea.sosna.stroke.model.privacy;

import java.time.OffsetDateTime;

/**
 * Стан згоди та запиту на видалення поточного користувача (GET /api/user/me/privacy).
 *
 * @param consentUpToDate   користувач погодився з поточною версією Політики конфіденційності
 * @param deletionScheduledAt коли акаунт буде видалено (null — запиту немає)
 */
public record PrivacyStatusResponse(OffsetDateTime privacyAcceptedAt, String privacyPolicyVersion,
		String currentPolicyVersion, boolean consentUpToDate, OffsetDateTime deletionRequestedAt,
		OffsetDateTime deletionScheduledAt, int deletionGraceDays, int inactiveUserDays, String inactiveAction) {
}
