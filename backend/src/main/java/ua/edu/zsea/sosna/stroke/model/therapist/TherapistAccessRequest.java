package ua.edu.zsea.sosna.stroke.model.therapist;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** The patient grants access to the specialist with this email */
public record TherapistAccessRequest(@NotBlank @Size(max = 255) String email) {
}
