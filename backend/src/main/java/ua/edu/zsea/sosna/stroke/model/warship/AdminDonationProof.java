package ua.edu.zsea.sosna.stroke.model.warship;

import java.time.OffsetDateTime;

import ua.edu.zsea.sosna.stroke.domain.DonationProof;
import ua.edu.zsea.sosna.stroke.domain.User;
import ua.edu.zsea.sosna.stroke.model.DonationProofStatus;

/** Receipt in the administrator's review list; the file is loaded separately */
public record AdminDonationProof(Long userId, String fullName, String email, DonationProofStatus status,
		String fileName, String contentType, String comment, OffsetDateTime submittedAt) {

	public static AdminDonationProof from(DonationProof p, User u) {
		return new AdminDonationProof(p.getUserId(), u.getFullName(), u.getEmail(), p.getStatus(), p.getFileName(),
				p.getContentType(), p.getComment(), p.getSubmittedAt());
	}
}
