package ua.edu.zsea.sosna.stroke.landmarks;

/** The recognition service (gRPC) is unavailable — the connection is closed with code 1011 */
public class DetectorUnavailableException extends RuntimeException {

	public DetectorUnavailableException(final String message, final Throwable cause) {
		super(message, cause);
	}

}
