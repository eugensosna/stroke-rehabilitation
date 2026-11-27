package ua.edu.zsea.sosna.stroke.util;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

/**
 * Хеш токенів для зберігання в БД: у разі витоку бази refresh-токени не можна використати (Privacy by Design).
 * Токени — випадкові JWT з високою ентропією, тож SHA-256 без солі достатньо.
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
