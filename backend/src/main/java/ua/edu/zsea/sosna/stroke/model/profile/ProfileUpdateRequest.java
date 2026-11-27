package ua.edu.zsea.sosna.stroke.model.profile;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Часткове оновлення профілю (PATCH /api/user/profile). null — поле не змінюється; порожній рядок у bio
 * чи avatar — очистити.
 */
public record ProfileUpdateRequest(
		@Size(min = NAME_MIN, max = NAME_MAX, message = "{validation.profile.name.size}")
		@Pattern(regexp = "^[\\p{L}\\p{N}_. -]+$", message = "{validation.profile.name.pattern}")
		String name,
		@Size(min = 2, max = 100, message = "{validation.profile.fullName.size}")
		String fullName,
		@Size(max = BIO_MAX, message = "{validation.profile.bio.size}")
		String bio,
		@Size(max = AVATAR_MAX, message = "{validation.profile.avatar.size}")
		String avatar) {

	public static final int NAME_MIN = 3;
	public static final int NAME_MAX = 30;
	public static final int BIO_MAX = 300;
	/** Найбільша довжина data URL аватара (≈ 300 КБ зображення) */
	public static final int AVATAR_MAX = 400_000;
}
