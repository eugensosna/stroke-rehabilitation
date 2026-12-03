package ua.edu.zsea.sosna.stroke.model.therapist;

import java.time.OffsetDateTime;

/** Specialist to whom the current patient granted access */
public record TherapistInfo(Long id, String fullName, String email, OffsetDateTime assignedAt) {
}
