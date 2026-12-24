package ua.edu.zsea.sosna.stroke.service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import ua.edu.zsea.sosna.stroke.domain.DonationProof;
import ua.edu.zsea.sosna.stroke.domain.User;
import ua.edu.zsea.sosna.stroke.model.DonationProofStatus;
import ua.edu.zsea.sosna.stroke.model.warship.AdminDonationProof;
import ua.edu.zsea.sosna.stroke.model.warship.ProofFile;
import ua.edu.zsea.sosna.stroke.model.warship.ProofInfo;
import ua.edu.zsea.sosna.stroke.model.warship.ProofUploadRequest;
import ua.edu.zsea.sosna.stroke.model.warship.WarshipStatus;
import ua.edu.zsea.sosna.stroke.repos.DonationProofRepository;
import ua.edu.zsea.sosna.stroke.repos.UserRepository;
import ua.edu.zsea.sosna.stroke.util.Messages;
import ua.edu.zsea.sosna.stroke.util.NotFoundException;

/**
 * Warship page for Russian-language browsers (the language check itself is done by the browser): shown at most
 * once a day, never after an administrator accepted a donation receipt, and not at all when switched off on the
 * server ({@code stroke.warship.enabled=false}, env STROKE_WARSHIP_ENABLED).
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class WarshipService {

	private static final Pattern DATA_URL = Pattern.compile("^data:([a-z]+/[a-z0-9.+-]+);base64,([A-Za-z0-9+/]+={0,2})$");

	/** Accepted receipt types and the first bytes of such a file */
	private static final Map<String, byte[]> SIGNATURES = Map.of(
			"image/jpeg", new byte[] { (byte) 0xFF, (byte) 0xD8, (byte) 0xFF },
			"image/png", new byte[] { (byte) 0x89, 'P', 'N', 'G' },
			"image/webp", new byte[] { 'R', 'I', 'F', 'F' },
			"application/pdf", new byte[] { '%', 'P', 'D', 'F' });

	private final UserRepository userRepository;
	private final DonationProofRepository proofRepository;

	private Clock clock = Clock.systemUTC();

	@Value("${stroke.warship.enabled:true}")
	private boolean enabled = true;

	/** Whether the Warship page is switched on on this server */
	public boolean isEnabled() {
		return enabled;
	}

	/** For tests */
	void setEnabled(boolean enabled) {
		this.enabled = enabled;
	}

	/** For tests */
	void setClock(Clock clock) {
		this.clock = clock;
	}

	@Transactional(readOnly = true)
	public WarshipStatus status(String email, String timezone) {
		User user = user(email);
		ZoneId zone = ProfileService.zone(timezone);
		OffsetDateTime shownAt = user.getWarshipShownAt();
		boolean shownToday = shownAt != null
				&& shownAt.atZoneSameInstant(zone).toLocalDate().equals(LocalDate.now(clock.withZone(zone)));
		ProofInfo proof = ProofInfo.from(proofRepository.findById(user.getId()).orElse(null));
		return new WarshipStatus(enabled, user.isWarshipExempt(), enabled && !user.isWarshipExempt() && !shownToday,
				proof);
	}

	/** The browser has just shown the Warship page */
	@Transactional
	public void markShown(String email) {
		user(email).setWarshipShownAt(OffsetDateTime.now(clock));
	}

	/** Attach a receipt; it replaces an earlier one that is waiting for review or was rejected */
	@Transactional
	public ProofInfo submitProof(String email, ProofUploadRequest request) {
		User user = user(email);
		if (user.isWarshipExempt()) {
			throw new ResponseStatusException(HttpStatus.CONFLICT, Messages.get("error.warship.alreadyExempt"));
		}
		String contentType = validFile(request.dataUrl());
		DonationProof proof = proofRepository.findById(user.getId()).orElseGet(() -> new DonationProof(user.getId()));
		proof.setStatus(DonationProofStatus.PENDING);
		proof.setFileName(request.fileName().strip());
		proof.setContentType(contentType);
		proof.setFileData(request.dataUrl());
		proof.setComment(request.comment() == null || request.comment().isBlank() ? null : request.comment().strip());
		proof.setSubmittedAt(OffsetDateTime.now(clock));
		proof.setDecidedAt(null);
		log.info("donation receipt submitted by user {}", user.getId());
		return ProofInfo.from(proofRepository.save(proof));
	}

	/** Receipts waiting for review, oldest first */
	@Transactional(readOnly = true)
	public List<AdminDonationProof> pending() {
		return proofRepository.findByStatusOrderBySubmittedAtAsc(DonationProofStatus.PENDING).stream()
				.map(p -> AdminDonationProof.from(p, userRepository.findById(p.getUserId()).orElseThrow()))
				.toList();
	}

	@Transactional(readOnly = true)
	public ProofFile file(Long userId) {
		DonationProof proof = proof(userId);
		if (proof.getFileData() == null) {
			throw new NotFoundException(Messages.get("error.warship.proofNotFound"));
		}
		return new ProofFile(proof.getFileName(), proof.getContentType(), proof.getFileData());
	}

	/** Accept or reject a receipt; the file is deleted in both cases */
	@Transactional
	public void decide(Long userId, boolean approve) {
		DonationProof proof = proof(userId);
		if (proof.getStatus() != DonationProofStatus.PENDING) {
			throw new ResponseStatusException(HttpStatus.CONFLICT, Messages.get("error.warship.alreadyDecided"));
		}
		proof.setStatus(approve ? DonationProofStatus.APPROVED : DonationProofStatus.REJECTED);
		proof.setDecidedAt(OffsetDateTime.now(clock));
		proof.setFileData(null);
		if (approve) {
			userRepository.findById(userId).orElseThrow().setWarshipExempt(true);
		}
		log.info("donation receipt of user {} {}", userId, approve ? "approved" : "rejected");
	}

	/** Administrator switches the exemption on or off directly */
	@Transactional
	public void setExempt(Long userId, boolean exempt) {
		User user = userRepository.findById(userId)
				.orElseThrow(() -> new NotFoundException(Messages.get("error.notFound.user")));
		user.setWarshipExempt(exempt);
		log.info("warship exemption of user {} set to {}", userId, exempt);
	}

	/** Checks the data URL and returns its content type */
	private static String validFile(String dataUrl) {
		Matcher m = DATA_URL.matcher(dataUrl);
		if (!m.matches() || !SIGNATURES.containsKey(m.group(1))) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, Messages.get("error.warship.fileType"));
		}
		byte[] bytes = Base64.getDecoder().decode(m.group(2));
		if (bytes.length > ProofUploadRequest.MAX_FILE_BYTES) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, Messages.get("validation.warship.file.size"));
		}
		byte[] signature = SIGNATURES.get(m.group(1));
		if (bytes.length < signature.length) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, Messages.get("error.warship.fileType"));
		}
		for (int i = 0; i < signature.length; i++) {
			if (bytes[i] != signature[i]) {
				throw new ResponseStatusException(HttpStatus.BAD_REQUEST, Messages.get("error.warship.fileType"));
			}
		}
		return m.group(1);
	}

	private DonationProof proof(Long userId) {
		return proofRepository.findById(userId)
				.orElseThrow(() -> new NotFoundException(Messages.get("error.warship.proofNotFound")));
	}

	private User user(String email) {
		return userRepository.findByEmail(email)
				.orElseThrow(() -> new NotFoundException(Messages.get("error.notFound.user")));
	}
}
