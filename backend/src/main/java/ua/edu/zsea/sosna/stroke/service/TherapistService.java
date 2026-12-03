package ua.edu.zsea.sosna.stroke.service;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import ua.edu.zsea.sosna.stroke.domain.ExerciseSeries;
import ua.edu.zsea.sosna.stroke.domain.ExerciseSettings;
import ua.edu.zsea.sosna.stroke.domain.TherapistPatient;
import ua.edu.zsea.sosna.stroke.domain.User;
import ua.edu.zsea.sosna.stroke.model.Roles;
import ua.edu.zsea.sosna.stroke.model.therapist.PatientSummary;
import ua.edu.zsea.sosna.stroke.model.therapist.PlanView;
import ua.edu.zsea.sosna.stroke.model.therapist.TherapistInfo;
import ua.edu.zsea.sosna.stroke.repos.CalibrationRepository;
import ua.edu.zsea.sosna.stroke.repos.ExerciseSeriesRepository;
import ua.edu.zsea.sosna.stroke.repos.ExerciseSeriesRepository.LastSeries;
import ua.edu.zsea.sosna.stroke.repos.ExerciseSeriesRepository.SeriesBrief;
import ua.edu.zsea.sosna.stroke.repos.ExerciseSettingsRepository;
import ua.edu.zsea.sosna.stroke.repos.TherapistPatientRepository;
import ua.edu.zsea.sosna.stroke.repos.UserRepository;
import ua.edu.zsea.sosna.stroke.service.PatientMonitor.Completion;
import ua.edu.zsea.sosna.stroke.util.Messages;
import ua.edu.zsea.sosna.stroke.util.NotFoundException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Specialist dashboard. Access is granted and revoked by the patient; every request for a patient's data checks the
 * link, and a patient without a link looks the same as a non-existent one (404).
 */
@Service
@Slf4j
@RequiredArgsConstructor
public class TherapistService {

	static final int MAX_SERIES = 1000;

	private final TherapistPatientRepository linkRepository;
	private final UserRepository userRepository;
	private final UserEntityService userEntityService;
	private final ExerciseSeriesRepository seriesRepository;
	private final CalibrationRepository calibrationRepository;
	private final ExerciseSettingsRepository settingsRepository;
	private final ExerciseService exerciseService;
	private final ExercisePlanService planService;
	private final ObjectMapper objectMapper;

	// ── patient side: who has access ──

	@Transactional(readOnly = true)
	public List<TherapistInfo> myTherapists(final String patientEmail) {
		final User patient = userEntityService.findByEmail(patientEmail);
		return linkRepository.findByPatientIdOrderByAssignedAtAsc(patient.getId()).stream()
				.map(link -> toInfo(link.getTherapist(), link)).toList();
	}

	@Transactional
	public TherapistInfo grantAccess(final String patientEmail, final String therapistEmail) {
		return grantAccess(patientEmail, userRepository.findByEmail(therapistEmail.trim())
				.filter(u -> u.getRole() == Roles.SPECIALIST)
				.orElseThrow(() -> new NotFoundException(Messages.get("error.therapist.notFound"))));
	}

	@Transactional
	TherapistInfo grantAccess(final String patientEmail, final User therapist) {
		final User patient = userEntityService.findByEmail(patientEmail);
		if (therapist.getId().equals(patient.getId())) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, Messages.get("error.therapist.self"));
		}
		final TherapistPatient link = linkRepository
				.findByTherapistIdAndPatientId(therapist.getId(), patient.getId())
				.orElseGet(() -> linkRepository.save(new TherapistPatient(therapist.getId(), patient.getId(),
						OffsetDateTime.now(ZoneOffset.UTC))));
		log.info("patient {} granted access to therapist {}", patient.getId(), therapist.getId());
		return toInfo(therapist, link);
	}

	@Transactional
	public void revokeAccess(final String patientEmail, final Long therapistId) {
		final User patient = userEntityService.findByEmail(patientEmail);
		linkRepository.deleteLink(therapistId, patient.getId());
		log.info("patient {} revoked access of therapist {}", patient.getId(), therapistId);
	}

	private static TherapistInfo toInfo(final User therapist, final TherapistPatient link) {
		return new TherapistInfo(therapist.getId(), therapist.getFullName(), therapist.getEmail(),
				link.getAssignedAt());
	}

	// ── specialist side ──

	/** Patients who granted access, ordered by name */
	@Transactional(readOnly = true)
	public List<PatientSummary> patients(final String therapistEmail, final String timezone) {
		final User therapist = userEntityService.findByEmail(therapistEmail);
		return summaries(linkRepository.findByTherapistId(therapist.getId()), ProfileService.zone(timezone));
	}

	@Transactional(readOnly = true)
	public PatientSummary patient(final String therapistEmail, final Long patientId, final String timezone) {
		return summaries(List.of(link(therapistEmail, patientId)), ProfileService.zone(timezone)).get(0);
	}

	/** Series reports from newest to oldest, at most {@value #MAX_SERIES} */
	@Transactional(readOnly = true)
	public List<JsonNode> series(final String therapistEmail, final Long patientId, final OffsetDateTime from,
			final OffsetDateTime to, final String exerciseId) {
		link(therapistEmail, patientId);
		final OffsetDateTime start = from != null ? from : OffsetDateTime.of(2000, 1, 1, 0, 0, 0, 0, ZoneOffset.UTC);
		final OffsetDateTime end = to != null ? to : OffsetDateTime.of(2999, 1, 1, 0, 0, 0, 0, ZoneOffset.UTC);
		final PageRequest page = PageRequest.of(0, MAX_SERIES);
		final List<ExerciseSeries> list = exerciseId == null || exerciseId.isBlank()
				? seriesRepository.findByUserIdAndStartedAtBetweenOrderByStartedAtDesc(patientId, start, end, page)
				: seriesRepository.findByUserIdAndExerciseIdAndStartedAtBetweenOrderByStartedAtDesc(patientId,
						exerciseId, start, end, page);
		return list.stream().map(exerciseService::toRecord).toList();
	}

	/** Calibration history from oldest to newest */
	@Transactional(readOnly = true)
	public List<JsonNode> calibrations(final String therapistEmail, final Long patientId) {
		link(therapistEmail, patientId);
		return calibrationRepository.findByUserIdOrderByCreatedAtAsc(patientId).stream()
				.map(exerciseService::toRecord).toList();
	}

	/** 404 — the settings have not been set yet, the client uses the defaults */
	@Transactional(readOnly = true)
	public JsonNode settings(final String therapistEmail, final Long patientId) {
		link(therapistEmail, patientId);
		return settingsRepository.findByUserId(patientId).map(s -> objectMapper.readTree(s.getSettings()))
				.orElseThrow(() -> new NotFoundException(Messages.get("error.settings.notFound")));
	}

	@Transactional
	public JsonNode saveSettings(final String therapistEmail, final Long patientId, final JsonNode body) {
		final TherapistPatient link = link(therapistEmail, patientId);
		ExercisePayloads.validateSettings(body);
		final ExerciseSettings settings = settingsRepository.findByUserId(patientId).orElseGet(() -> {
			final ExerciseSettings created = new ExerciseSettings();
			created.setUser(link.getPatient());
			return created;
		});
		settings.setSettings(objectMapper.writeValueAsString(body));
		settings.setUpdatedAt(OffsetDateTime.now(ZoneOffset.UTC));
		settingsRepository.save(settings);
		log.info("therapist {} updated exercise settings of patient {}", link.getTherapistId(), patientId);
		return body;
	}

	/** 404 if the patient has not granted access to the specialist */
	@Transactional(readOnly = true)
	public void requireAccess(final String therapistEmail, final Long patientId) {
		link(therapistEmail, patientId);
	}

	/** The link between the specialist and the patient; 404 if the patient has not granted access */
	private TherapistPatient link(final String therapistEmail, final Long patientId) {
		final User therapist = userEntityService.findByEmail(therapistEmail);
		return linkRepository.findByTherapistIdAndPatientId(therapist.getId(), patientId)
				.orElseThrow(() -> new NotFoundException(Messages.get("error.therapist.patientNotFound")));
	}

	private List<PatientSummary> summaries(final List<TherapistPatient> links, final ZoneId zone) {
		if (links.isEmpty()) {
			return List.of();
		}
		final List<Long> ids = links.stream().map(TherapistPatient::getPatientId).toList();
		final LocalDate today = LocalDate.now(zone);
		final Map<Long, List<SeriesBrief>> series = seriesRepository
				.findBriefSince(ids, today.minusDays(13).atStartOfDay(zone).toOffsetDateTime()).stream()
				.collect(Collectors.groupingBy(SeriesBrief::userId));
		final Map<Long, OffsetDateTime> last = seriesRepository.findLast(ids).stream()
				.collect(Collectors.toMap(LastSeries::userId, LastSeries::startedAt));
		final Map<Long, List<PlanView>> plans = planService.inForce(ids, today.minusDays(6), today);
		return links.stream()
				.map(link -> summary(link, series.getOrDefault(link.getPatientId(), List.of()),
						plans.getOrDefault(link.getPatientId(), List.of()), last.get(link.getPatientId()), today, zone))
				.sorted(Comparator.comparing(PatientSummary::fullName, String.CASE_INSENSITIVE_ORDER)).toList();
	}

	/** @param series series of the last 14 days */
	private PatientSummary summary(final TherapistPatient link, final List<SeriesBrief> series,
			final List<PlanView> plans, final OffsetDateTime lastSeriesAt, final LocalDate today, final ZoneId zone) {
		final User patient = link.getPatient();
		final LocalDate weekStart = today.minusDays(6);
		final Map<Boolean, List<SeriesBrief>> byWeek = series.stream().collect(
				Collectors.partitioningBy(s -> !PatientMonitor.day(s.startedAt(), zone).isBefore(weekStart)));
		final List<SeriesBrief> week = byWeek.get(true);
		final long days = week.stream().map(s -> PatientMonitor.day(s.startedAt(), zone)).distinct().count();
		final Completion completion = PatientMonitor.completion(plans, week, weekStart, today, zone);
		final Completion pastDays = PatientMonitor.completion(plans, week, weekStart, today.minusDays(1), zone);
		final JsonNode settings = settingsRepository.findByUserId(patient.getId())
				.map(s -> objectMapper.readTree(s.getSettings())).orElse(null);
		final List<String> exercises = settings == null ? null
				: settings.path("exercises").valueStream().map(JsonNode::asString).toList();
		final JsonNode calibration = PatientMonitor.applyMinRanges(calibrationRepository
				.findFirstByUserIdOrderByCreatedAtDescIdDesc(patient.getId()).map(exerciseService::toRecord)
				.orElse(null), settings);
		return new PatientSummary(patient.getId(), patient.getFullName(), patient.getEmail(), link.getAssignedAt(),
				lastSeriesAt, (int) days, week.size(), completion.planned(), completion.done(),
				PatientMonitor.successRate(week, 1), calibration, PatientMonitor.alerts(link.getAssignedAt(),
						lastSeriesAt, pastDays, week, byWeek.get(false), calibration, exercises, today, zone));
	}

}
