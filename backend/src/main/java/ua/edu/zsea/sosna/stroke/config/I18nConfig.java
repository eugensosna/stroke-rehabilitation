package ua.edu.zsea.sosna.stroke.config;

import org.springframework.context.MessageSource;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.i18n.LocaleContextHolder;
import org.springframework.web.servlet.LocaleResolver;
import org.springframework.web.servlet.i18n.AcceptHeaderLocaleResolver;

import ua.edu.zsea.sosna.stroke.util.Messages;

/**
 * Мова відповідей API: з заголовка {@code Accept-Language} (фронтенд передає мову інтерфейсу), підтримуються
 * uk, en, de; без заголовка або для іншої мови — українська.
 */
@Configuration
public class I18nConfig {

	public I18nConfig() {
		// поза HTTP-запитом (планові завдання, WebSocket) — українська, а не мова ОС сервера
		LocaleContextHolder.setDefaultLocale(Messages.DEFAULT_LOCALE);
	}

	@Bean
	public LocaleResolver localeResolver() {
		final AcceptHeaderLocaleResolver resolver = new AcceptHeaderLocaleResolver();
		resolver.setSupportedLocales(Messages.SUPPORTED_LOCALES);
		resolver.setDefaultLocale(Messages.DEFAULT_LOCALE);
		return resolver;
	}

	/** Спільний із {@link Messages} MessageSource: його використовують і повідомлення Bean Validation */
	@Bean
	public MessageSource messageSource() {
		return Messages.source();
	}

}
