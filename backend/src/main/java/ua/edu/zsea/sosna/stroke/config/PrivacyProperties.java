package ua.edu.zsea.sosna.stroke.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

import lombok.Getter;
import lombok.Setter;

/**
 * Personal data protection settings (GDPR): Privacy Policy version, retention and deletion periods.
 * Defaults are safe: cleanup is enabled.
 */
@Getter
@Setter
@ConfigurationProperties("stroke.privacy")
public class PrivacyProperties {

	/** Current Privacy Policy version; consent is stored together with it */
	private String policyVersion = "1.0";

	/** Grace period between a deletion request and the actual deletion, days (0 — immediately) */
	private int deletionGraceDays = 14;

	private Retention retention = new Retention();

	@Getter
	@Setter
	public static class Retention {

		/** Whether to run the scheduled cleanup */
		private boolean enabled = true;

		/** Cleanup schedule (Spring cron) */
		private String cron = "0 30 3 * * *";

		/** How many days to keep expired/revoked sign-in tokens */
		private int expiredTokensDays = 7;

		/** A profile without sign-ins for longer than this is considered inactive, days (0 — never clean up) */
		private int inactiveUserDays = 730;

		/** What to do with an inactive profile */
		private InactiveAction inactiveAction = InactiveAction.ANONYMIZE;
	}

	public enum InactiveAction {
		/** Delete personal data, keep anonymised numerical statistics */
		ANONYMIZE,
		/** Delete the account with all data */
		DELETE
	}
}
