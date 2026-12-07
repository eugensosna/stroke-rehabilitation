package ua.edu.zsea.sosna.stroke.service.privacy;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import lombok.RequiredArgsConstructor;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.SerializationFeature;
import ua.edu.zsea.sosna.stroke.config.PrivacyProperties;
import ua.edu.zsea.sosna.stroke.domain.Calibration;
import ua.edu.zsea.sosna.stroke.domain.ExercisePlan;
import ua.edu.zsea.sosna.stroke.domain.ExerciseSeries;
import ua.edu.zsea.sosna.stroke.domain.Game;
import ua.edu.zsea.sosna.stroke.domain.GameMotion;
import ua.edu.zsea.sosna.stroke.domain.GameStats;
import ua.edu.zsea.sosna.stroke.domain.TherapistPatient;
import ua.edu.zsea.sosna.stroke.domain.User;
import ua.edu.zsea.sosna.stroke.repos.CalibrationRepository;
import ua.edu.zsea.sosna.stroke.repos.DonationProofRepository;
import ua.edu.zsea.sosna.stroke.repos.ExercisePlanRepository;
import ua.edu.zsea.sosna.stroke.repos.ExerciseSeriesRepository;
import ua.edu.zsea.sosna.stroke.repos.ExerciseSettingsRepository;
import ua.edu.zsea.sosna.stroke.repos.GameRepository;
import ua.edu.zsea.sosna.stroke.repos.GameStatsRepository;
import ua.edu.zsea.sosna.stroke.repos.TherapistPatientRepository;

/**
 * Right of access and portability (GDPR Art. 15, 20): all user data in machine-readable form — JSON or
 * a ZIP archive with CSV files. The password hash and sign-in tokens are not exported: they are security means,
 * not personal data.
 */
@Service
@Transactional(readOnly = true)
@RequiredArgsConstructor
public class DataExportService {

	private final GameRepository gameRepository;
	private final GameStatsRepository gameStatsRepository;
	private final ExerciseSeriesRepository seriesRepository;
	private final CalibrationRepository calibrationRepository;
	private final ExerciseSettingsRepository settingsRepository;
	private final ExercisePlanRepository planRepository;
	private final TherapistPatientRepository therapistPatientRepository;
	private final DonationProofRepository donationProofRepository;
	private final PrivacyProperties privacyProperties;
	private final ObjectMapper objectMapper;

	/** Set of export tables: name → rows (ordered columns) */
	Map<String, List<Map<String, Object>>> collect(User user) {
		Long id = user.getId();
		Map<String, List<Map<String, Object>>> data = new LinkedHashMap<>();

		Map<String, Object> profile = new LinkedHashMap<>();
		profile.put("id", user.getId());
		profile.put("email", user.getEmail());
		profile.put("nickname", user.getName());
		profile.put("fullName", user.getFullName());
		profile.put("bio", user.getBio());
		profile.put("avatar", user.getAvatar());
		profile.put("role", user.getRole() == null ? null : user.getRole().name());
		profile.put("authProvider", user.getAuthProvider() == null ? null : user.getAuthProvider().name());
		profile.put("registeredAt", user.getDateCreated());
		profile.put("lastUpdated", user.getLastUpdated());
		profile.put("lastLoginAt", user.getLastLoginAt());
		profile.put("privacyAcceptedAt", user.getPrivacyAcceptedAt());
		profile.put("privacyPolicyVersion", user.getPrivacyPolicyVersion());
		profile.put("deletionRequestedAt", user.getDeletionRequestedAt());
		profile.put("warshipExempt", user.isWarshipExempt());
		profile.put("warshipShownAt", user.getWarshipShownAt());
		data.put("profile", List.of(profile));

		List<Map<String, Object>> stats = new ArrayList<>();
		List<Map<String, Object>> motions = new ArrayList<>();
		for (GameStats s : gameStatsRepository.findAllByUserIdOrderByStartDesc(id)) {
			Map<String, Object> row = new LinkedHashMap<>();
			row.put("id", s.getId());
			row.put("gameName", s.getGameName());
			row.put("start", s.getStart());
			row.put("durationS", s.getDuration());
			row.put("motionsCount", s.getMotionsCount());
			row.put("totalDistance", s.getTotalDistance());
			row.put("averageDistance", s.getAverageDistance());
			row.put("maxDistance", s.getMaxDistance());
			row.put("averageSpeed", s.getAverageSpeed());
			row.put("maxSpeed", s.getMaxSpeed());
			row.put("dateCreated", s.getDateCreated());
			stats.add(row);
			for (GameMotion m : s.getMotions()) {
				Map<String, Object> mr = new LinkedHashMap<>();
				mr.put("gameStatsId", s.getId());
				mr.put("startOffsetMs", m.getStartOffsetMs());
				mr.put("durationMs", m.getDurationMs());
				mr.put("startX", m.getStartX());
				mr.put("startY", m.getStartY());
				mr.put("endX", m.getEndX());
				mr.put("endY", m.getEndY());
				mr.put("distance", m.getDistance());
				mr.put("speed", m.getSpeed());
				motions.add(mr);
			}
		}
		data.put("game_stats", stats);
		data.put("game_motions", motions);

		List<Map<String, Object>> games = new ArrayList<>();
		for (Game g : gameRepository.findAllByUserId(id)) {
			Map<String, Object> row = new LinkedHashMap<>();
			row.put("id", g.getId());
			row.put("name", g.getName());
			row.put("statisticId", g.getStatistic() == null ? null : g.getStatistic().getId());
			row.put("dateCreated", g.getDateCreated());
			games.add(row);
		}
		data.put("games", games);

		List<Map<String, Object>> series = new ArrayList<>();
		for (ExerciseSeries s : seriesRepository.findByUserIdOrderByStartedAtDesc(id, Pageable.unpaged())) {
			Map<String, Object> row = new LinkedHashMap<>();
			row.put("id", s.getId());
			row.put("exerciseId", s.getExerciseId());
			row.put("startedAt", s.getStartedAt());
			row.put("savedAt", s.getSavedAt());
			row.put("attempts", s.getAttempts());
			row.put("successes", s.getSuccesses());
			row.put("startLevel", s.getStartLevel());
			row.put("endLevel", s.getEndLevel());
			row.put("report", s.getReport());
			series.add(row);
		}
		data.put("exercise_series", series);

		List<Map<String, Object>> calibrations = new ArrayList<>();
		for (Calibration c : calibrationRepository.findByUserIdOrderByCreatedAtAsc(id)) {
			Map<String, Object> row = new LinkedHashMap<>();
			row.put("id", c.getId());
			row.put("createdAt", c.getCreatedAt());
			row.put("kind", c.getKind());
			row.put("ranges", c.getRanges());
			calibrations.add(row);
		}
		data.put("calibrations", calibrations);

		List<Map<String, Object>> settings = new ArrayList<>();
		settingsRepository.findByUserId(id).ifPresent(s -> {
			Map<String, Object> row = new LinkedHashMap<>();
			row.put("updatedAt", s.getUpdatedAt());
			row.put("settings", s.getSettings());
			settings.add(row);
		});
		data.put("exercise_settings", settings);

		List<Map<String, Object>> plans = new ArrayList<>();
		for (ExercisePlan p : planRepository.findByPatientIdOrderByPlanDateAsc(id)) {
			Map<String, Object> row = new LinkedHashMap<>();
			row.put("from", p.getPlanDate());
			row.put("updatedAt", p.getUpdatedAt());
			row.put("items", p.getItems());
			plans.add(row);
		}
		data.put("exercise_plans", plans);

		// who has access to the training data (GDPR Art. 15(1)(c) — recipients)
		List<Map<String, Object>> therapists = new ArrayList<>();
		for (TherapistPatient link : therapistPatientRepository.findByPatientIdOrderByAssignedAtAsc(id)) {
			Map<String, Object> row = new LinkedHashMap<>();
			row.put("fullName", link.getTherapist().getFullName());
			row.put("email", link.getTherapist().getEmail());
			row.put("assignedAt", link.getAssignedAt());
			therapists.add(row);
		}
		data.put("therapists", therapists);

		List<Map<String, Object>> proofs = new ArrayList<>();
		donationProofRepository.findById(id).ifPresent(p -> {
			Map<String, Object> row = new LinkedHashMap<>();
			row.put("status", p.getStatus().name());
			row.put("fileName", p.getFileName());
			row.put("contentType", p.getContentType());
			row.put("comment", p.getComment());
			row.put("submittedAt", p.getSubmittedAt());
			row.put("decidedAt", p.getDecidedAt());
			row.put("file", p.getFileData());
			proofs.add(row);
		});
		data.put("donation_proofs", proofs);
		return data;
	}

	/** JSON: nested JSON strings (reports, ranges, settings) are expanded into objects */
	public byte[] exportJson(User user) {
		Map<String, Object> root = new LinkedHashMap<>();
		root.put("exportedAt", OffsetDateTime.now());
		root.put("format", "stroke-rehabilitation/user-data-export/v1");
		root.put("privacyPolicyVersion", privacyProperties.getPolicyVersion());
		Map<String, List<Map<String, Object>>> data = collect(user);
		for (String table : List.of("exercise_series", "calibrations", "exercise_settings", "exercise_plans")) {
			for (Map<String, Object> row : data.get(table)) {
				for (String key : List.of("report", "ranges", "settings", "items")) {
					if (row.get(key) instanceof String raw) {
						row.put(key, parseOrRaw(raw));
					}
				}
			}
		}
		root.put("profile", data.remove("profile").get(0));
		root.putAll(data);
		return objectMapper.writer().with(SerializationFeature.INDENT_OUTPUT).writeValueAsBytes(root);
	}

	/** ZIP with one CSV per table (UTF-8 with BOM — opens correctly in Excel) */
	public byte[] exportCsvZip(User user) {
		ByteArrayOutputStream out = new ByteArrayOutputStream();
		try (ZipOutputStream zip = new ZipOutputStream(out, StandardCharsets.UTF_8)) {
			for (var table : collect(user).entrySet()) {
				zip.putNextEntry(new ZipEntry(table.getKey() + ".csv"));
				zip.write(toCsv(table.getValue()).getBytes(StandardCharsets.UTF_8));
				zip.closeEntry();
			}
		} catch (IOException e) {
			throw new UncheckedIOException(e);
		}
		return out.toByteArray();
	}

	static String toCsv(List<Map<String, Object>> rows) {
		StringBuilder sb = new StringBuilder("﻿");
		if (rows.isEmpty()) {
			return sb.toString();
		}
		List<String> header = new ArrayList<>(rows.get(0).keySet());
		sb.append(String.join(",", header.stream().map(DataExportService::csvCell).toList())).append("\r\n");
		for (Map<String, Object> row : rows) {
			sb.append(String.join(",", header.stream().map(h -> csvCell(row.get(h))).toList())).append("\r\n");
		}
		return sb.toString();
	}

	/** RFC 4180 + protection against CSV formula injection in spreadsheet editors */
	static String csvCell(Object value) {
		if (value == null) {
			return "";
		}
		String s = value.toString();
		if (!s.isEmpty() && "=+-@\t\r".indexOf(s.charAt(0)) >= 0 && !(value instanceof Number)) {
			s = "'" + s;
		}
		if (s.contains(",") || s.contains("\"") || s.contains("\n") || s.contains("\r")) {
			s = "\"" + s.replace("\"", "\"\"") + "\"";
		}
		return s;
	}

	private Object parseOrRaw(String raw) {
		try {
			return objectMapper.readTree(raw);
		} catch (RuntimeException e) {
			return raw;
		}
	}
}
