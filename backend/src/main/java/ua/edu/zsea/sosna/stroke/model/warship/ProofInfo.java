package ua.edu.zsea.sosna.stroke.model.warship;

import java.time.OffsetDateTime;

import ua.edu.zsea.sosna.stroke.domain.DonationProof;
import ua.edu.zsea.sosna.stroke.model.DonationProofStatus;

/** Receipt as the user sees it; the file itself is not returned */
public record ProofInfo(DonationProofStatus status, String fileName, String comment, OffsetDateTime submittedAt,
		OffsetDateTime decidedAt) {

	public static ProofInfo from(DonationProof p) {
		return p == null ? null
				: new ProofInfo(p.getStatus(), p.getFileName(), p.getComment(), p.getSubmittedAt(), p.getDecidedAt());
	}
}
