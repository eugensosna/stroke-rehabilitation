package ua.edu.zsea.sosna.stroke.model.therapist;

import java.time.OffsetDateTime;

/** Who invites: the patient sees it before granting access */
public record InvitationInfo(String specialistName, OffsetDateTime expiresAt) {
}
