package ua.edu.zsea.sosna.stroke.service.privacy;

import java.time.OffsetDateTime;
import java.util.UUID;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import ua.edu.zsea.sosna.stroke.domain.User;
import ua.edu.zsea.sosna.stroke.repos.CalibrationRepository;
import ua.edu.zsea.sosna.stroke.repos.DonationProofRepository;
import ua.edu.zsea.sosna.stroke.repos.ExercisePlanRepository;
import ua.edu.zsea.sosna.stroke.repos.ExerciseSeriesRepository;
import ua.edu.zsea.sosna.stroke.repos.ExerciseSettingsRepository;
import ua.edu.zsea.sosna.stroke.repos.GameRepository;
import ua.edu.zsea.sosna.stroke.repos.GameStatsRepository;
import ua.edu.zsea.sosna.stroke.repos.TherapistInvitationRepository;
import ua.edu.zsea.sosna.stroke.repos.TherapistPatientRepository;
import ua.edu.zsea.sosna.stroke.repos.UserRepository;
import ua.edu.zsea.sosna.stroke.repos.accessTokenRepository;
import ua.edu.zsea.sosna.stroke.util.Messages;
import ua.edu.zsea.sosna.stroke.util.NotFoundException;

/**
 * Right to erasure (GDPR Art. 17): cascading deletion of the account with all related data, or anonymisation —
 * deleting personal data while keeping anonymised numerical statistics.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AccountErasureService {

	/** Display name of an anonymised profile */
	public static final String ANONYMIZED_NAME = "Анонімізований користувач";

	private final UserRepository userRepository;
	private final accessTokenRepository accessTokenRepository;
	private final GameRepository gameRepository;
	private final GameStatsRepository gameStatsRepository;
	private final ExerciseSeriesRepository seriesRepository;
	private final CalibrationRepository calibrationRepository;
	private final ExerciseSettingsRepository settingsRepository;
	private final TherapistPatientRepository therapistPatientRepository;
	private final TherapistInvitationRepository invitationRepository;
	private final ExercisePlanRepository planRepository;
	private final DonationProofRepository donationProofRepository;
	private final PasswordEncoder passwordEncoder;

	/** Completely delete the account and all related records */
	@Transactional
	public void delete(Long userId) {
		User user = userRepository.findById(userId).orElseThrow(() -> new NotFoundException(Messages.get("error.notFound.user")));
		accessTokenRepository.hardDeleteByUserId(userId);
		gameRepository.deleteAll(gameRepository.findAllByUserId(userId));
		gameRepository.detachStatisticsOfUser(userId);
		// movements (game_motions) are deleted in cascade together with the statistics
		gameStatsRepository.deleteAll(gameStatsRepository.findAllByUserIdOrderByStartDesc(userId));
		seriesRepository.deleteByUserId(userId);
		calibrationRepository.deleteByUserId(userId);
		settingsRepository.deleteByUserId(userId);
		planRepository.deleteAllOfPatient(userId);
		donationProofRepository.deleteById(userId);
		therapistPatientRepository.deleteAllOfUser(userId);
		invitationRepository.deleteAllOfTherapist(userId);
		userRepository.delete(user);
		log.info("account {} erased", userId);
	}

	/**
	 * Anonymise the profile: remove email, names, bio, avatar, tokens and consents; signing in becomes impossible. Numerical
	 * training statistics stay linked to the anonymised record.
	 */
	@Transactional
	public void anonymize(Long userId) {
		User user = userRepository.findById(userId).orElseThrow(() -> new NotFoundException(Messages.get("error.notFound.user")));
		accessTokenRepository.hardDeleteByUserId(userId);
		therapistPatientRepository.deleteAllOfUser(userId);
		invitationRepository.deleteAllOfTherapist(userId);
		// the receipt names the payer
		donationProofRepository.deleteById(userId);
		user.setEmail("anonymized-" + UUID.randomUUID() + "@anonymized.invalid");
		user.setName(null);
		user.setFullName(ANONYMIZED_NAME);
		user.setBio(null);
		user.setAvatar(null);
		user.setPassword(passwordEncoder.encode(UUID.randomUUID().toString() + UUID.randomUUID()));
		user.setResetUuid(null);
		user.setResetStart(null);
		user.setPrivacyAcceptedAt(null);
		user.setPrivacyPolicyVersion(null);
		user.setLastLoginAt(null);
		user.setDeletionRequestedAt(null);
		user.setAnonymizedAt(OffsetDateTime.now());
		userRepository.save(user);
		log.info("account {} anonymized", userId);
	}
}
