package ua.edu.zsea.sosna.stroke.util;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

/**
 * Token hash for storage in the DB: if the database leaks, the refresh tokens cannot be used (privacy by design).
 * Tokens are random high-entropy JWTs, so unsalted SHA-256 is sufficient.
 */
public final class TokenHasher {

	private TokenHasher() {
	}

	public static String sha256(String token) {
		try {
			byte[] digest = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
			return HexFormat.of().formatHex(digest);
		} catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException("SHA-256 unavailable", e);
		}
	}
}
