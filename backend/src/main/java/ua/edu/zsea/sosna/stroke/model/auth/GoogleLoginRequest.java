package ua.edu.zsea.sosna.stroke.model.auth;

import jakarta.validation.constraints.NotBlank;

/**
 * ID token (credential), отриманий фронтендом від Google Identity Services.
 *
 * @param acceptPrivacy явна згода з Політикою конфіденційності; обов'язкова, лише якщо акаунт створюється
 *                      вперше
 */
public record GoogleLoginRequest(@NotBlank String credential, Boolean acceptPrivacy) {

	@Override
	public String toString() {
		return "GoogleLoginRequest[credential=***, acceptPrivacy=" + acceptPrivacy + "]";
	}
}
