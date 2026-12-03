package ua.edu.zsea.sosna.stroke.model.therapist;

import java.time.LocalDate;
import java.util.List;

/**
 * Plan for a day.
 *
 * @param date since when this plan has been in force; null — no plan yet
 */
public record PlanView(LocalDate date, List<PlanItem> items) {
}
