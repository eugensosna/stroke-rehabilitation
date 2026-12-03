package ua.edu.zsea.sosna.stroke.model.profile;

import java.time.OffsetDateTime;

/**
 * Profile of the current user (GET/PATCH /api/user/profile). Contract — docs/api-profile.md.
 *
 * @param avatar "preset:{id}", image data URL or null
 */
public record ProfileResponse(Long id, String email, String name, String fullName, String bio, String avatar,
		String authProvider, boolean hasPassword, String role, OffsetDateTime registeredAt, Rank rank) {

	/**
	 * Status based on the total training time.
	 *
	 * @param nextLevelMin threshold of the next level, min (null — highest level)
	 * @param progressPct  progress to the next level, 0..100
	 */
	public record Rank(int level, String title, double playTimeMin, Integer nextLevelMin, int progressPct) {
	}
}
