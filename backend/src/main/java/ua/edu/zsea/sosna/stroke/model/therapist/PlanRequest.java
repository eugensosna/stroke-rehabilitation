package ua.edu.zsea.sosna.stroke.model.therapist;

import java.time.LocalDate;
import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Plan in force from {@code date} until the next plan; an empty list — rest */
public record PlanRequest(@NotNull LocalDate date, @NotNull @Size(max = 20) List<@Valid @NotNull PlanItem> items) {
}
