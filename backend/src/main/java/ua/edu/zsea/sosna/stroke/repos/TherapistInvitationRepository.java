package ua.edu.zsea.sosna.stroke.repos;

import java.time.OffsetDateTime;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import ua.edu.zsea.sosna.stroke.domain.TherapistInvitation;

public interface TherapistInvitationRepository extends JpaRepository<TherapistInvitation, String> {

	Optional<TherapistInvitation> findByCodeHashAndExpiresAtAfter(String codeHash, OffsetDateTime now);

	/** 1 — the invitation has been used by this call, 0 — somebody else was faster */
	@Modifying
	@Query("delete from TherapistInvitation i where i.codeHash = :codeHash")
	int use(@Param("codeHash") String codeHash);

	@Modifying
	@Query("delete from TherapistInvitation i where i.expiresAt < :now")
	int deleteExpired(@Param("now") OffsetDateTime now);

	@Modifying
	@Query("delete from TherapistInvitation i where i.therapistId = :therapistId")
	int deleteAllOfTherapist(@Param("therapistId") Long therapistId);

}
