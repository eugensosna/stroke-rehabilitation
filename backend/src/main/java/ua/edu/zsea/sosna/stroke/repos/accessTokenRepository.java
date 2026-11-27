package ua.edu.zsea.sosna.stroke.repos;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import java.time.OffsetDateTime;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.transaction.annotation.Transactional;

import ua.edu.zsea.sosna.stroke.domain.AccessToken;

public interface accessTokenRepository extends JpaRepository<AccessToken, Long> {

	Optional<AccessToken> findByRefreshToken(String refreshToken);

	/** Фізичне видалення (сутність має @SoftDelete, тож JPQL лише позначив би записи) */
	@Modifying
	@Transactional
	@Query(value = "delete from access_tokens where user_id = :userId", nativeQuery = true)
	int hardDeleteByUserId(@Param("userId") Long userId);

	/** Видалити прострочені та відкликані токени, старші за межу */
	@Modifying
	@Transactional
	@Query(value = "delete from access_tokens where end_time < :before or (deleted = true and last_updated < :before)", nativeQuery = true)
	int purgeExpired(@Param("before") OffsetDateTime before);

}
