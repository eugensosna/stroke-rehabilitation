package ua.edu.zsea.sosna.stroke.model.warship;

/**
 * Warship state of the current user.
 *
 * @param enabled   the Warship page is switched on on this server (stroke.warship.enabled)
 * @param exempt    an administrator accepted a donation: never show the Warship page
 * @param showToday the page is due: enabled, not exempt and not shown yet today (in the user's time zone)
 * @param proof     the attached receipt, or null
 */
public record WarshipStatus(boolean enabled, boolean exempt, boolean showToday, ProofInfo proof) {
}
