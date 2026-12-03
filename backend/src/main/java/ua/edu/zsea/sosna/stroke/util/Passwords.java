package ua.edu.zsea.sosna.stroke.util;

import java.nio.charset.StandardCharsets;

import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.server.ResponseStatusException;

public final class Passwords {

	/** bcrypt does not accept more; a Cyrillic letter takes 2 bytes */
	private static final int MAX_BYTES = 72;

	private Passwords() {
	}

	/** Hash of a new password; 400 if it is too long for bcrypt */
	public static String encode(final PasswordEncoder encoder, final String password) {
		if (password.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, Messages.get("error.password.tooLong"));
		}
		return encoder.encode(password);
	}

}
