package ua.edu.zsea.sosna.stroke.service;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;
import ua.edu.zsea.sosna.stroke.domain.ExercisePlan;
import ua.edu.zsea.sosna.stroke.model.therapist.PlanItem;
import ua.edu.zsea.sosna.stroke.model.therapist.PlanRequest;
import ua.edu.zsea.sosna.stroke.model.therapist.PlanView;
import ua.edu.zsea.sosna.stroke.repos.ExercisePlanRepository;
import ua.edu.zsea.sosna.stroke.util.Messages;

/** Training plans: series of each exercise per day. The specialist's access is checked by the caller. */
@Service
@Slf4j
@RequiredArgsConstructor
public class ExercisePlanService {

	private final ExercisePlanRepository planRepository;
	private final UserEntityService userEntityService;
	private final ObjectMapper objectMapper;

	@Transactional(readOnly = true)
	public PlanView myPlan(final String patientEmail, final LocalDate date) {
		return inForce(userEntityService.findByEmail(patientEmail).getId(), date);
	}

	@Transactional(readOnly = true)
	public PlanView inForce(final Long patientId, final LocalDate date) {
		return planRepository.findFirstByPatientIdAndPlanDateLessThanEqualOrderByPlanDateDesc(patientId, date)
				.map(this::view).orElse(new PlanView(null, List.of()));
	}

	/** The past cannot be changed: otherwise the share of completed series would lose its meaning */
	@Transactional
	public PlanView save(final Long patientId, final PlanRequest request, final String timezone) {
		if (request.date().isBefore(LocalDate.now(ProfileService.zone(timezone)))) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, Messages.get("error.plan.past"));
		}
		final Set<String> seen = new HashSet<>();
		for (final PlanItem item : request.items()) {
			if (!ExercisePayloads.EXERCISE_IDS.contains(item.exerciseId()) || !seen.add(item.exerciseId())) {
				throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
						Messages.get("payload.unknownExercise", item.exerciseId()));
			}
		}
		final ExercisePlan plan = planRepository.findById(new ExercisePlan.Key(patientId, request.date()))
				.orElseGet(() -> {
					final ExercisePlan created = new ExercisePlan();
					created.setPatientId(patientId);
					created.setPlanDate(request.date());
					return created;
				});
		plan.setItems(objectMapper.writeValueAsString(request.items()));
		plan.setUpdatedAt(OffsetDateTime.now(ZoneOffset.UTC));
		log.info("plan of patient {} from {} updated", patientId, request.date());
		return view(planRepository.save(plan));
	}

	/** Plans of the patients in force in the period, from oldest to newest */
	Map<Long, List<PlanView>> inForce(final Collection<Long> patientIds, final LocalDate from, final LocalDate to) {
		return planRepository.findInForce(patientIds, from, to).stream().collect(
				Collectors.groupingBy(ExercisePlan::getPatientId, Collectors.mapping(this::view, Collectors.toList())));
	}

	private PlanView view(final ExercisePlan plan) {
		return new PlanView(plan.getPlanDate(), objectMapper.readValue(plan.getItems(), new TypeReference<>() {
		}));
	}

}
