package ua.edu.zsea.sosna.stroke.repos;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import ua.edu.zsea.sosna.stroke.domain.TherapistPatient;

public interface TherapistPatientRepository extends JpaRepository<TherapistPatient, TherapistPatient.Key> {

	@EntityGraph(attributePaths = "patient")
	List<TherapistPatient> findByTherapistId(Long therapistId);

	@EntityGraph(attributePaths = "patient")
	Optional<TherapistPatient> findByTherapistIdAndPatientId(Long therapistId, Long patientId);

	@EntityGraph(attributePaths = "therapist")
	List<TherapistPatient> findByPatientIdOrderByAssignedAtAsc(Long patientId);

	@Modifying
	@Query("delete from TherapistPatient tp where tp.therapistId = :therapistId and tp.patientId = :patientId")
	int deleteLink(@Param("therapistId") Long therapistId, @Param("patientId") Long patientId);

	@Modifying
	@Query("delete from TherapistPatient tp where tp.therapistId = :therapistId")
	int deleteAllOfTherapist(@Param("therapistId") Long therapistId);

	/** Links in both roles — when the account is erased */
	@Modifying
	@Query("delete from TherapistPatient tp where tp.therapistId = :userId or tp.patientId = :userId")
	int deleteAllOfUser(@Param("userId") Long userId);

}
