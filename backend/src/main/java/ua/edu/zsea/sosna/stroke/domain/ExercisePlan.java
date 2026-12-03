package ua.edu.zsea.sosna.stroke.domain;

import java.io.Serializable;
import java.time.LocalDate;
import java.time.OffsetDateTime;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Number of series of each exercise per day. The plan is in force from its date until the next plan, so the
 * specialist does not have to repeat it every day.
 */
@Entity
@Table(name = "exercise_plans")
@IdClass(ExercisePlan.Key.class)
@Getter
@Setter
@NoArgsConstructor
public class ExercisePlan {

	public record Key(Long patientId, LocalDate planDate) implements Serializable {
	}

	@Id
	@Column(name = "patient_id", nullable = false, updatable = false)
	private Long patientId;

	@Id
	@Column(name = "plan_date", nullable = false, updatable = false)
	private LocalDate planDate;

	/** JSON: [{ "exerciseId": "pinch", "series": 2 }] */
	@Column(nullable = false, columnDefinition = "text")
	private String items;

	@Column(name = "updated_at", nullable = false)
	private OffsetDateTime updatedAt;

}
