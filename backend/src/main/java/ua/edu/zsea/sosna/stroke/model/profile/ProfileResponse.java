package ua.edu.zsea.sosna.stroke.model.profile;

import java.time.OffsetDateTime;

/**
 * Профіль поточного користувача (GET/PATCH /api/user/profile). Контракт — docs/api-profile.md.
 *
 * @param avatar "preset:{id}", data URL зображення або null
 */
public record ProfileResponse(Long id, String email, String name, String fullName, String bio, String avatar,
		String authProvider, String role, OffsetDateTime registeredAt, Rank rank) {

	/**
	 * Статус за загальним часом тренувань.
	 *
	 * @param nextLevelMin поріг наступного рівня, хв (null — найвищий рівень)
	 * @param progressPct  прогрес до наступного рівня, 0..100
	 */
	public record Rank(int level, String title, double playTimeMin, Integer nextLevelMin, int progressPct) {
	}
}
