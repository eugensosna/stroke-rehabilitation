package ua.edu.zsea.sosna.stroke.model.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Change of the user's own password.
 *
 * @param currentPassword not needed only for a Google account that has no password yet
 */
public record PasswordChangeRequest(String currentPassword,
		@NotBlank @Size(min = 6, max = 128) String newPassword) {

	/** The passwords do not end up in logs via toString() */
	@Override
	public String toString() {
		return "PasswordChangeRequest[currentPassword=***, newPassword=***]";
	}
}
