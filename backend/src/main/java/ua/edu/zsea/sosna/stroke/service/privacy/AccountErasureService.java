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
import ua.edu.zsea.sosna.stroke.repos.ExerciseSeriesRepository;
import ua.edu.zsea.sosna.stroke.repos.ExerciseSettingsRepository;
import ua.edu.zsea.sosna.stroke.repos.GameRepository;
import ua.edu.zsea.sosna.stroke.repos.GameStatsRepository;
import ua.edu.zsea.sosna.stroke.repos.UserRepository;
import ua.edu.zsea.sosna.stroke.repos.accessTokenRepository;
import ua.edu.zsea.sosna.stroke.util.Messages;
import ua.edu.zsea.sosna.stroke.util.NotFoundException;

/**
 * Право на видалення (ст. 17 GDPR): каскадне видалення акаунта з усіма пов'язаними даними або анонімізація —
 * видалення персональних даних зі збереженням знеособленої числової статистики.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AccountErasureService {

	/** Відображуване ім'я знеособленого профілю */
	public static final String ANONYMIZED_NAME = "Анонімізований користувач";

	private final UserRepository userRepository;
	private final accessTokenRepository accessTokenRepository;
	private final GameRepository gameRepository;
	private final GameStatsRepository gameStatsRepository;
	private final ExerciseSeriesRepository seriesRepository;
	private final CalibrationRepository calibrationRepository;
	private final ExerciseSettingsRepository settingsRepository;
	private final PasswordEncoder passwordEncoder;

	/** Повністю видалити акаунт і всі пов'язані записи */
	@Transactional
	public void delete(Long userId) {
		User user = userRepository.findById(userId).orElseThrow(() -> new NotFoundException(Messages.get("error.notFound.user")));
		accessTokenRepository.hardDeleteByUserId(userId);
		gameRepository.deleteAll(gameRepository.findAllByUserId(userId));
		gameRepository.detachStatisticsOfUser(userId);
		// рухи (game_motions) видаляються каскадно разом зі статистикою
		gameStatsRepository.deleteAll(gameStatsRepository.findAllByUserIdOrderByStartDesc(userId));
		seriesRepository.deleteByUserId(userId);
		calibrationRepository.deleteByUserId(userId);
		settingsRepository.deleteByUserId(userId);
		userRepository.delete(user);
		log.info("account {} erased", userId);
	}

	/**
	 * Знеособити профіль: прибрати email, імена, bio, аватар, токени і згоди; вхід стає неможливим. Числова
	 * статистика занять лишається прив'язаною до знеособленого запису.
	 */
	@Transactional
	public void anonymize(Long userId) {
		User user = userRepository.findById(userId).orElseThrow(() -> new NotFoundException(Messages.get("error.notFound.user")));
		accessTokenRepository.hardDeleteByUserId(userId);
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
