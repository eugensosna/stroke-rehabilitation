package ua.edu.zsea.sosna.stroke.model;

import java.time.OffsetDateTime;

import ua.edu.zsea.sosna.stroke.domain.User;

/** Account in the administrator's list; training data is not included */
public record AdminUser(Long id, String fullName, String email, Roles role, AuthProvider authProvider,
		OffsetDateTime registeredAt, OffsetDateTime lastLoginAt, boolean warshipExempt) {

	public static AdminUser from(final User u) {
		return new AdminUser(u.getId(), u.getFullName(), u.getEmail(), u.getRole() == null ? Roles.PATIENT : u.getRole(),
				u.getAuthProvider(), u.getDateCreated(), u.getLastLoginAt(), u.isWarshipExempt());
	}

}
