package ua.edu.zsea.sosna.stroke.service;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Locale;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import ua.edu.zsea.sosna.stroke.domain.TherapistInvitation;
import ua.edu.zsea.sosna.stroke.domain.User;
import ua.edu.zsea.sosna.stroke.model.Roles;
import ua.edu.zsea.sosna.stroke.model.therapist.Invitation;
import ua.edu.zsea.sosna.stroke.model.therapist.InvitationInfo;
import ua.edu.zsea.sosna.stroke.model.therapist.TherapistInfo;
import ua.edu.zsea.sosna.stroke.repos.TherapistInvitationRepository;
import ua.edu.zsea.sosna.stroke.repos.UserRepository;
import ua.edu.zsea.sosna.stroke.util.Messages;
import ua.edu.zsea.sosna.stroke.util.NotFoundException;
import ua.edu.zsea.sosna.stroke.util.TokenHasher;

/**
 * Invitations: the specialist creates a temporary code (also used in a link), and the patient accepts it. The code
 * gives no access to anything by itself — the patient's consent does.
 */
@Service
@Slf4j
@RequiredArgsConstructor
public class TherapistInvitationService {

	static final Duration VALID_FOR = Duration.ofHours(72);
	static final int CODE_LENGTH = 8;
	/** Without 0/O, 1/I/L: the patient may copy the code by hand */
	private static final String ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

	private final TherapistInvitationRepository invitationRepository;
	private final UserRepository userRepository;
	private final UserEntityService userEntityService;
	private final TherapistService therapistService;
	private final SecureRandom random = new SecureRandom();

	@Transactional
	public Invitation create(final String therapistEmail) {
		final User therapist = userEntityService.findByEmail(therapistEmail);
		final OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
		invitationRepository.deleteExpired(now);
		final StringBuilder code = new StringBuilder(CODE_LENGTH);
		for (int i = 0; i < CODE_LENGTH; i++) {
			code.append(ALPHABET.charAt(random.nextInt(ALPHABET.length())));
		}
		final OffsetDateTime expiresAt = now.plus(VALID_FOR);
		invitationRepository.save(new TherapistInvitation(hash(code.toString()), therapist.getId(), expiresAt));
		log.info("therapist {} created an invitation", therapist.getId());
		return new Invitation(code.toString(), expiresAt);
	}

	@Transactional(readOnly = true)
	public InvitationInfo info(final String code) {
		final TherapistInvitation invitation = find(code);
		return new InvitationInfo(therapist(invitation).getFullName(), invitation.getExpiresAt());
	}

	@Transactional
	public TherapistInfo accept(final String patientEmail, final String code) {
		final TherapistInvitation invitation = find(code);
		final TherapistInfo info = therapistService.grantAccess(patientEmail, therapist(invitation));
		if (invitationRepository.use(invitation.getCodeHash()) == 0) {
			throw notFound(); // used at the same time by somebody else — the link is rolled back
		}
		return info;
	}

	private TherapistInvitation find(final String code) {
		return invitationRepository
				.findByCodeHashAndExpiresAtAfter(hash(code), OffsetDateTime.now(ZoneOffset.UTC))
				.orElseThrow(TherapistInvitationService::notFound);
	}

	private User therapist(final TherapistInvitation invitation) {
		return userRepository.findById(invitation.getTherapistId()).filter(u -> u.getRole() == Roles.SPECIALIST)
				.orElseThrow(TherapistInvitationService::notFound);
	}

	/** Case, spaces and dashes do not matter */
	private static String hash(final String code) {
		return TokenHasher.sha256(code.replaceAll("[\\s-]", "").toUpperCase(Locale.ROOT));
	}

	private static NotFoundException notFound() {
		return new NotFoundException(Messages.get("error.invitation.notFound"));
	}

}
