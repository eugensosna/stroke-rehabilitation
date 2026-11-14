package ua.edu.zsea.sosna.stroke.model.profile;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Часткове оновлення профілю (PATCH /api/user/profile). null — поле не змінюється; порожній рядок у bio
 * чи avatar — очистити.
 */
public record ProfileUpdateRequest(
		@Size(min = NAME_MIN, max = NAME_MAX, message = "Нікнейм має містити від 3 до 30 символів")
		@Pattern(regexp = "^[\\p{L}\\p{N}_. -]+$", message = "Нікнейм може містити лише літери, цифри, пробіл і символи _ . -")
		String name,
		@Size(min = 2, max = 100, message = "Ім'я має містити від 2 до 100 символів")
		String fullName,
		@Size(max = BIO_MAX, message = "Інформація про себе — не більше 300 символів")
		String bio,
		@Size(max = AVATAR_MAX, message = "Зображення аватара завелике")
		String avatar) {

	public static final int NAME_MIN = 3;
	public static final int NAME_MAX = 30;
	public static final int BIO_MAX = 300;
	/** Найбільша довжина data URL аватара (≈ 300 КБ зображення) */
	public static final int AVATAR_MAX = 400_000;
}
