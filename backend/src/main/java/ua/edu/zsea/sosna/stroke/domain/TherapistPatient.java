package ua.edu.zsea.sosna.stroke.domain;

import java.io.Serializable;
import java.time.OffsetDateTime;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * The patient granted the rehabilitation specialist access to their training data.
 * A patient may have several specialists; the patient can revoke access at any time.
 */
@Entity
@Table(name = "therapist_patients")
@IdClass(TherapistPatient.Key.class)
@Getter
@Setter
@NoArgsConstructor
public class TherapistPatient {

	public record Key(Long therapistId, Long patientId) implements Serializable {
	}

	@Id
	@Column(name = "therapist_id", nullable = false, updatable = false)
	private Long therapistId;

	@Id
	@Column(name = "patient_id", nullable = false, updatable = false)
	private Long patientId;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "therapist_id", insertable = false, updatable = false)
	private User therapist;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "patient_id", insertable = false, updatable = false)
	private User patient;

	@Column(name = "assigned_at", nullable = false)
	private OffsetDateTime assignedAt;

	public TherapistPatient(final Long therapistId, final Long patientId, final OffsetDateTime assignedAt) {
		this.therapistId = therapistId;
		this.patientId = patientId;
		this.assignedAt = assignedAt;
	}

}
