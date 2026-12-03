package ua.edu.zsea.sosna.stroke.service;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import ua.edu.zsea.sosna.stroke.domain.User;
import ua.edu.zsea.sosna.stroke.model.Roles;
import ua.edu.zsea.sosna.stroke.model.AdminUser;
import ua.edu.zsea.sosna.stroke.model.AdminUserRequest;
import ua.edu.zsea.sosna.stroke.model.UserDTO;

public interface UserEntityService {

	/** Accounts for the administrator, without the anonymised ones */
	List<AdminUser> findAll();

	UserDTO get(Long id);

	User findByEmail(String email);

	User findByName(String name);

	/** 409 if the email is taken */
	AdminUser create(AdminUserRequest request);

	void update(Long id, UserDTO userDTO);

	/** Assigning a role by an administrator (not to oneself); a user who is no longer a specialist loses access to the patients */
	void setRole(String adminEmail, Long id, Roles role);

	/** New password from an administrator (not for oneself); the user has to sign in again on all devices */
	void setPassword(String adminEmail, Long id, String newPassword);

	void delete(Long id);

	boolean nameExists(String name);

	boolean emailExists(String email);

	Map<Long, Long> getUserValues();

	User get(long userId);

}
