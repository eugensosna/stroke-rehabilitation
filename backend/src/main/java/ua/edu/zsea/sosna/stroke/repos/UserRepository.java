package ua.edu.zsea.sosna.stroke.repos;

import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.Query;
import java.util.List;
import java.time.OffsetDateTime;
import ua.edu.zsea.sosna.stroke.domain.User;

public interface UserRepository extends JpaRepository<User, Long> {

	Optional<User> findByEmail(String email);

	boolean existsByEmail(String email);

	boolean existsByNameIgnoreCase(String name);

	Optional<User> findByName(String name);


	/** Акаунти, для яких минув пільговий строк після запиту на видалення */
	List<User> findByDeletionRequestedAtBefore(OffsetDateTime before);

	/**
	 * Неактивні, ще не знеособлені профілі без прав адміністратора: останній вхід (або реєстрація, якщо входів
	 * не було) раніше за межу.
	 */
	@Query("select u from User u where u.anonymizedAt is null and (u.role is null or u.role <> ua.edu.zsea.sosna.stroke.model.Roles.ADMIN) "
			+ "and coalesce(u.lastLoginAt, u.dateCreated) < :before")
	List<User> findInactiveSince(@Param("before") OffsetDateTime before);

}
