package ua.edu.zsea.sosna.stroke.model.warship;

/**
 * Warship state of the current user.
 *
 * @param exempt    an administrator accepted a donation: never show the Warship page
 * @param showToday the page has not been shown yet today (in the user's time zone)
 * @param proof     the attached receipt, or null
 */
public record WarshipStatus(boolean exempt, boolean showToday, ProofInfo proof) {
}
