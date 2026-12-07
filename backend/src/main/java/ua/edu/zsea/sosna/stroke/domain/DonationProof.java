package ua.edu.zsea.sosna.stroke.domain;

import java.time.OffsetDateTime;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import ua.edu.zsea.sosna.stroke.model.DonationProofStatus;

/**
 * Donation receipt that a user attached in the profile; an administrator reviews it. The file is kept only
 * until the decision.
 */
@Entity
@Table(name = "donation_proofs")
@Getter
@Setter
@NoArgsConstructor
public class DonationProof {

	@Id
	@Column(name = "user_id", nullable = false, updatable = false)
	private Long userId;

	@Column(nullable = false, length = 16)
	@Enumerated(EnumType.STRING)
	private DonationProofStatus status;

	@Column(name = "file_name")
	private String fileName;

	@Column(name = "content_type", length = 64)
	private String contentType;

	/** Data URL of the receipt; null once the administrator has decided */
	@Column(name = "file_data", columnDefinition = "text")
	private String fileData;

	@Column(length = 500)
	private String comment;

	@Column(name = "submitted_at", nullable = false)
	private OffsetDateTime submittedAt;

	@Column(name = "decided_at")
	private OffsetDateTime decidedAt;

	public DonationProof(Long userId) {
		this.userId = userId;
	}
}
