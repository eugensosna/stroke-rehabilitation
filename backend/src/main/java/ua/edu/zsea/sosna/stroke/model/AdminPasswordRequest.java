package ua.edu.zsea.sosna.stroke.model;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** New password set by an administrator for a user who has forgotten theirs */
public record AdminPasswordRequest(@NotBlank @Size(min = 6, max = 128) String newPassword) {

	/** The password does not end up in logs via toString() */
	@Override
	public String toString() {
		return "AdminPasswordRequest[newPassword=***]";
	}

}
