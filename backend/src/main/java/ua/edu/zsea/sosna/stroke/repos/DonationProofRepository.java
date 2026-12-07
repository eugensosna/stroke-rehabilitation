package ua.edu.zsea.sosna.stroke.repos;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import ua.edu.zsea.sosna.stroke.domain.DonationProof;
import ua.edu.zsea.sosna.stroke.model.DonationProofStatus;

public interface DonationProofRepository extends JpaRepository<DonationProof, Long> {

	List<DonationProof> findByStatusOrderBySubmittedAtAsc(DonationProofStatus status);
}
