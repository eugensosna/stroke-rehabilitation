package ua.edu.zsea.sosna.stroke.model;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** New account created by an administrator; the user is asked for consent to the Privacy Policy after signing in */
public record AdminUserRequest(@NotBlank @Size(max = 255) String fullName,
		@NotBlank @Email @Size(max = 255) String email, @NotBlank @Size(min = 6, max = 128) String password,
		@NotNull Roles role) {

	/** Personal data and the password do not end up in logs via toString() */
	@Override
	public String toString() {
		return "AdminUserRequest[fullName=***, email=***, password=***, role=" + role + "]";
	}

}
