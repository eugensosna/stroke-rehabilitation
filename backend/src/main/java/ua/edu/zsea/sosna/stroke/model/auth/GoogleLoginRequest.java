package ua.edu.zsea.sosna.stroke.model.auth;

import jakarta.validation.constraints.NotBlank;

/**
 * ID token (credential) received by the frontend from Google Identity Services.
 *
 * @param acceptPrivacy explicit consent to the Privacy Policy; required only when the account is created
 *                      for the first time
 */
public record GoogleLoginRequest(@NotBlank String credential, Boolean acceptPrivacy) {

	@Override
	public String toString() {
		return "GoogleLoginRequest[credential=***, acceptPrivacy=" + acceptPrivacy + "]";
	}
}
