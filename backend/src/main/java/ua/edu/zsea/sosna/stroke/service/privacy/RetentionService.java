package ua.edu.zsea.sosna.stroke.service.privacy;

import java.time.Clock;
import java.time.OffsetDateTime;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import ua.edu.zsea.sosna.stroke.config.PrivacyProperties;
import ua.edu.zsea.sosna.stroke.config.PrivacyProperties.InactiveAction;
import ua.edu.zsea.sosna.stroke.domain.User;
import ua.edu.zsea.sosna.stroke.repos.UserRepository;
import ua.edu.zsea.sosna.stroke.repos.accessTokenRepository;

/**
 * Retention periods (GDPR Art. 5(1)(e)): daily cleanup of expired tokens, execution of deletion requests
 * after the grace period and anonymisation/deletion of inactive profiles. Settings —
 * {@code stroke.privacy.*}.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class RetentionService {

	private final PrivacyProperties properties;
	private final UserRepository userRepository;
	private final accessTokenRepository accessTokenRepository;
	private final AccountErasureService erasureService;

	private Clock clock = Clock.systemUTC();

	/** For tests */
	void setClock(Clock clock) {
		this.clock = clock;
	}

	@Scheduled(cron = "${stroke.privacy.retention.cron:0 30 3 * * *}")
	public void scheduledRun() {
		if (!properties.getRetention().isEnabled()) {
			return;
		}
		Report report = run();
		log.info("retention: tokens purged={}, accounts deleted on request={}, inactive processed={}", report.tokens(),
				report.deletionRequests(), report.inactive());
	}

	public record Report(int tokens, int deletionRequests, int inactive) {
	}

	public Report run() {
		OffsetDateTime now = OffsetDateTime.now(clock);
		var retention = properties.getRetention();
		int tokens = accessTokenRepository.purgeExpired(now.minusDays(Math.max(0, retention.getExpiredTokensDays())));

		int requests = 0;
		for (User user : userRepository.findByDeletionRequestedAtBefore(now.minusDays(properties.getDeletionGraceDays()))) {
			requests += safely(() -> erasureService.delete(user.getId()), user.getId());
		}

		int inactive = 0;
		if (retention.getInactiveUserDays() > 0) {
			for (User user : userRepository.findInactiveSince(now.minusDays(retention.getInactiveUserDays()))) {
				Runnable action = retention.getInactiveAction() == InactiveAction.DELETE
						? () -> erasureService.delete(user.getId())
						: () -> erasureService.anonymize(user.getId());
				inactive += safely(action, user.getId());
			}
		}
		return new Report(tokens, requests, inactive);
	}

	/** An error with one account does not stop processing the others */
	private static int safely(Runnable action, Long userId) {
		try {
			action.run();
			return 1;
		} catch (RuntimeException e) {
			log.error("retention: failed to process account {}: {}", userId, e.getMessage());
			return 0;
		}
	}
}
