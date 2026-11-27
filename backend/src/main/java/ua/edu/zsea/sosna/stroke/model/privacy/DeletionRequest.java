package ua.edu.zsea.sosna.stroke.model.privacy;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotNull;

/**
 * Запит на видалення акаунта.
 *
 * @param password поточний пароль — обов'язковий для акаунтів з паролем (не для входу через Google)
 * @param confirm  явне підтвердження
 */
public record DeletionRequest(String password,
		@NotNull @AssertTrue(message = "{validation.deletion.confirm}") Boolean confirm) {

	@Override
	public String toString() {
		return "DeletionRequest[password=***, confirm=" + confirm + "]";
	}
}
