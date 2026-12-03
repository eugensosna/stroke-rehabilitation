package ua.edu.zsea.sosna.stroke.domain;

import java.time.OffsetDateTime;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;

/** Temporary single-use invitation: the patient who accepts it grants access to the specialist */
@Entity
@Table(name = "therapist_invitations")
@Getter
@NoArgsConstructor
@AllArgsConstructor
public class TherapistInvitation {

	/** SHA-256 of the code; the code itself is shown to the specialist only once */
	@Id
	@Column(name = "code_hash", nullable = false, updatable = false, length = 64)
	private String codeHash;

	@Column(name = "therapist_id", nullable = false, updatable = false)
	private Long therapistId;

	@Column(name = "expires_at", nullable = false, updatable = false)
	private OffsetDateTime expiresAt;

}
