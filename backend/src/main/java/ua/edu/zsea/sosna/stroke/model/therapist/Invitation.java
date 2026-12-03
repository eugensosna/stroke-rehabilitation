package ua.edu.zsea.sosna.stroke.model.therapist;

import java.time.OffsetDateTime;

/** New invitation of the specialist; the code is returned only here */
public record Invitation(String code, OffsetDateTime expiresAt) {
}
