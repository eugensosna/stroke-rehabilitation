package ua.edu.zsea.sosna.stroke.config;

import java.util.Arrays;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.ServletWebSocketHandlerRegistry;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;
import org.springframework.web.socket.server.standard.ServletServerContainerFactoryBean;

import ua.edu.zsea.sosna.stroke.landmarks.LandmarksWebSocketHandler;

/**
 * WebSocket of the fallback hand recognition mode {@code /ws/landmarks}. Authentication happens with the first
 * message (the browser cannot send the Authorization header while opening the connection).
 * <p>
 * Temporarily disabled: recognition runs only on the client. To enable —
 * {@code stroke.landmarks.remote-enabled=true}.
 */
@Configuration
@ConditionalOnProperty(name = "stroke.landmarks.remote-enabled", havingValue = "true")
@EnableWebSocket
public class WebSocketConfig implements WebSocketConfigurer {

	/** A frame is a WebP/JPEG image downscaled to 256 px; with headroom */
	private static final int MAX_BINARY_BYTES = 512 * 1024;
	private static final int MAX_TEXT_BYTES = 16 * 1024;

	private final LandmarksWebSocketHandler landmarksHandler;
	private final String allowedOrigins;

	public WebSocketConfig(final LandmarksWebSocketHandler landmarksHandler,
			@Value("${stroke.cors.allowed-origins:*}") final String allowedOrigins) {
		this.landmarksHandler = landmarksHandler;
		this.allowedOrigins = allowedOrigins;
	}

	@Override
	public void registerWebSocketHandlers(final WebSocketHandlerRegistry registry) {
		final String[] origins = Arrays.stream(allowedOrigins.replace("\"", "").split(",")).map(String::trim)
				.filter(s -> !s.isEmpty()).toArray(String[]::new);
		// before ReactForwardController, which forwards all paths without a dot to index.html
		if (registry instanceof ServletWebSocketHandlerRegistry servletRegistry) {
			servletRegistry.setOrder(Ordered.HIGHEST_PRECEDENCE);
		}
		registry.addHandler(landmarksHandler, "/ws/landmarks")
				.setAllowedOriginPatterns(origins.length == 0 ? new String[] { "*" } : origins);
	}

	@Bean
	public ServletServerContainerFactoryBean createWebSocketContainer() {
		final ServletServerContainerFactoryBean container = new ServletServerContainerFactoryBean();
		container.setMaxBinaryMessageBufferSize(MAX_BINARY_BYTES);
		container.setMaxTextMessageBufferSize(MAX_TEXT_BYTES);
		return container;
	}

}
