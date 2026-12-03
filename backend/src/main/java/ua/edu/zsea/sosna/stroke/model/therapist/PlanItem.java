package ua.edu.zsea.sosna.stroke.model.therapist;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;

/** Number of series of one exercise per day */
public record PlanItem(@NotBlank String exerciseId, @Min(1) @Max(20) int series) {
}
