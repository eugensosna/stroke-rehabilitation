package ua.edu.zsea.sosna.stroke.repos;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import ua.edu.zsea.sosna.stroke.domain.ExercisePlan;

public interface ExercisePlanRepository extends JpaRepository<ExercisePlan, ExercisePlan.Key> {

	/** The plan in force on the given day */
	Optional<ExercisePlan> findFirstByPatientIdAndPlanDateLessThanEqualOrderByPlanDateDesc(Long patientId,
			LocalDate date);

	List<ExercisePlan> findByPatientIdOrderByPlanDateAsc(Long patientId);

	/** Plans in force on at least one day from {@code from} to {@code to}, from oldest to newest */
	@Query("select p from ExercisePlan p where p.patientId in :ids and p.planDate <= :to and (p.planDate >= :from "
			+ "or p.planDate = (select max(q.planDate) from ExercisePlan q where q.patientId = p.patientId and q.planDate < :from)) "
			+ "order by p.planDate")
	List<ExercisePlan> findInForce(@Param("ids") Collection<Long> ids, @Param("from") LocalDate from,
			@Param("to") LocalDate to);

	@Modifying
	@Query("delete from ExercisePlan p where p.patientId = :patientId")
	int deleteAllOfPatient(@Param("patientId") Long patientId);

}
