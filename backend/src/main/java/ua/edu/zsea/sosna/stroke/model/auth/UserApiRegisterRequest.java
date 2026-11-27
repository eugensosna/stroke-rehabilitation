package ua.edu.zsea.sosna.stroke.model.auth;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * Реєстрація. {@code acceptPrivacy} — явна згода з Політикою конфіденційності (чекбокс без позначки за
 * замовчуванням); без неї акаунт не створюється.
 */
public record UserApiRegisterRequest(@NotBlank @Size(max = 255) String fullname,
		@NotBlank @Email @Size(max = 255) String email, @NotBlank @Size(min = 6, max = 128) String password,
		@NotNull(message = "Потрібна згода з Політикою конфіденційності") @AssertTrue(message = "Потрібна згода з Політикою конфіденційності") Boolean acceptPrivacy) {

	/** Пароль не потрапляє в логи чи повідомлення про помилки через toString() */
	@Override
	public String toString() {
		return "UserApiRegisterRequest[fullname=***, email=***, password=***, acceptPrivacy=" + acceptPrivacy + "]";
	}
}
