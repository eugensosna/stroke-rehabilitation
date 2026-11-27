package ua.edu.zsea.sosna.stroke.repos;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import ua.edu.zsea.sosna.stroke.domain.Game;


public interface GameRepository extends JpaRepository<Game, Long> {

    Game findFirstByStatisticId(Long id);

    boolean existsByStatisticId(Long id);


    List<Game> findAllByUserId(Long userId);

    /** Detach other users' games from the statistics of the user being deleted */
    @Modifying
    @Query("update Game g set g.statistic = null where g.statistic.id in (select s.id from GameStats s where s.user.id = :userId)")
    int detachStatisticsOfUser(@Param("userId") Long userId);

}
