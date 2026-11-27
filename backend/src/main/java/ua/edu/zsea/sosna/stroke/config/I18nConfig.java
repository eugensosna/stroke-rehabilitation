package ua.edu.zsea.sosna.stroke.config;

import org.springframework.context.MessageSource;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.i18n.LocaleContextHolder;
import org.springframework.web.servlet.LocaleResolver;
import org.springframework.web.servlet.i18n.AcceptHeaderLocaleResolver;

import ua.edu.zsea.sosna.stroke.util.Messages;

/**
 * Language of API responses: from the {@code Accept-Language} header (the frontend sends the UI language); supported:
 * de, en, uk; without the header or for any other language — German.
 */
@Configuration
public class I18nConfig {

	public I18nConfig() {
		// outside an HTTP request (scheduled jobs, WebSocket) — German, not the server OS language
		LocaleContextHolder.setDefaultLocale(Messages.DEFAULT_LOCALE);
	}

	@Bean
	public LocaleResolver localeResolver() {
		final AcceptHeaderLocaleResolver resolver = new AcceptHeaderLocaleResolver();
		resolver.setSupportedLocales(Messages.SUPPORTED_LOCALES);
		resolver.setDefaultLocale(Messages.DEFAULT_LOCALE);
		return resolver;
	}

	/** MessageSource shared with {@link Messages}: Bean Validation messages use it as well */
	@Bean
	public MessageSource messageSource() {
		return Messages.source();
	}

}
