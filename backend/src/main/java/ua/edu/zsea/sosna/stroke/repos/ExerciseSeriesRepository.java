package ua.edu.zsea.sosna.stroke.repos;

import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.List;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import ua.edu.zsea.sosna.stroke.domain.ExerciseSeries;

public interface ExerciseSeriesRepository extends JpaRepository<ExerciseSeries, Long> {

	List<ExerciseSeries> findByUserIdOrderByStartedAtDesc(Long userId, Pageable pageable);

	List<ExerciseSeries> findByUserIdAndStartedAtGreaterThanEqualOrderByStartedAtDesc(Long userId,
			OffsetDateTime from, Pageable pageable);


	List<ExerciseSeries> findByUserIdAndStartedAtBetweenOrderByStartedAtDesc(Long userId, OffsetDateTime from,
			OffsetDateTime to, Pageable pageable);

	List<ExerciseSeries> findByUserIdAndExerciseIdAndStartedAtBetweenOrderByStartedAtDesc(Long userId,
			String exerciseId, OffsetDateTime from, OffsetDateTime to, Pageable pageable);

	/** Numerical part of a series without the report — for the patient list */
	record SeriesBrief(Long userId, String exerciseId, OffsetDateTime startedAt, Integer attempts, Integer successes) {
	}

	@Query("select new ua.edu.zsea.sosna.stroke.repos.ExerciseSeriesRepository$SeriesBrief(s.user.id, s.exerciseId, s.startedAt, s.attempts, s.successes) "
			+ "from ExerciseSeries s where s.user.id in :userIds and s.startedAt >= :from")
	List<SeriesBrief> findBriefSince(@Param("userIds") Collection<Long> userIds, @Param("from") OffsetDateTime from);

	record LastSeries(Long userId, OffsetDateTime startedAt) {
	}

	@Query("select new ua.edu.zsea.sosna.stroke.repos.ExerciseSeriesRepository$LastSeries(s.user.id, max(s.startedAt)) "
			+ "from ExerciseSeries s where s.user.id in :userIds group by s.user.id")
	List<LastSeries> findLast(@Param("userIds") Collection<Long> userIds);

	@Modifying
	long deleteByUserId(Long userId);

}
