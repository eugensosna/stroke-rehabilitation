package ua.edu.zsea.sosna.stroke.model.auth;

import jakarta.validation.constraints.NotNull;

public record UserLoginRequest(@NotNull String email, String password, String refreshToken) {

	/** Credentials do not end up in logs via toString() */
	@Override
	public String toString() {
		return "UserLoginRequest[email=***, password=***, refreshToken=***]";
	}
}
