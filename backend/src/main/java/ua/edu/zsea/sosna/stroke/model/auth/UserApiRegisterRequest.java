package ua.edu.zsea.sosna.stroke.model.auth;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * Registration. {@code acceptPrivacy} is explicit consent to the Privacy Policy (checkbox unticked by
 * default); without it no account is created.
 */
public record UserApiRegisterRequest(@NotBlank @Size(max = 255) String fullname,
		@NotBlank @Email @Size(max = 255) String email, @NotBlank @Size(min = 6, max = 128) String password,
		@NotNull(message = "{validation.privacy.consentRequired}") @AssertTrue(message = "{validation.privacy.consentRequired}") Boolean acceptPrivacy) {

	/** The password does not end up in logs or error messages via toString() */
	@Override
	public String toString() {
		return "UserApiRegisterRequest[fullname=***, email=***, password=***, acceptPrivacy=" + acceptPrivacy + "]";
	}
}
