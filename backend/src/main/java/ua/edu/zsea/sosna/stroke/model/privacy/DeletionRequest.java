package ua.edu.zsea.sosna.stroke.model.privacy;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotNull;

/**
 * Account deletion request.
 *
 * @param password current password — required unless it is a Google account without a password
 * @param confirm  explicit confirmation
 */
public record DeletionRequest(String password,
		@NotNull @AssertTrue(message = "{validation.deletion.confirm}") Boolean confirm) {

	@Override
	public String toString() {
		return "DeletionRequest[password=***, confirm=" + confirm + "]";
	}
}
