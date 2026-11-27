package ua.edu.zsea.sosna.stroke.model.auth;

import jakarta.validation.constraints.NotNull;

public record UserLoginRequest(@NotNull String email, String password, String refreshToken) {

	/** Облікові дані не потрапляють у логи через toString() */
	@Override
	public String toString() {
		return "UserLoginRequest[email=***, password=***, refreshToken=***]";
	}
}
