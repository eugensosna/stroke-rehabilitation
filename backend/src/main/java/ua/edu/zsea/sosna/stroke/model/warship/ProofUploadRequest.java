package ua.edu.zsea.sosna.stroke.model.warship;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Donation receipt: JPG, PNG, WebP or PDF as a data URL, at most {@link #MAX_FILE_BYTES}.
 */
public record ProofUploadRequest(
		@NotBlank(message = "{validation.warship.file.required}") @Size(max = 255, message = "{validation.warship.fileName.size}") String fileName,
		@NotBlank(message = "{validation.warship.file.required}") @Size(max = ProofUploadRequest.DATA_URL_MAX, message = "{validation.warship.file.size}") String dataUrl,
		@Size(max = 500, message = "{validation.warship.comment.size}") String comment) {

	public static final int MAX_FILE_BYTES = 2 * 1024 * 1024;
	/** Base64 inflates by 4/3, plus the "data:...;base64," prefix */
	public static final int DATA_URL_MAX = MAX_FILE_BYTES / 3 * 4 + 100;
}
