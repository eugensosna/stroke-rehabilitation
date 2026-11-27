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

	/** Physical deletion (the entity has @SoftDelete, so JPQL would only mark the records) */
	@Modifying
	@Transactional
	@Query(value = "delete from access_tokens where user_id = :userId", nativeQuery = true)
	int hardDeleteByUserId(@Param("userId") Long userId);

	/** Delete expired and revoked tokens older than the threshold */
	@Modifying
	@Transactional
	@Query(value = "delete from access_tokens where end_time < :before or (deleted = true and last_updated < :before)", nativeQuery = true)
	int purgeExpired(@Param("before") OffsetDateTime before);

}
