package ua.edu.zsea.sosna.stroke.util;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;

import org.springframework.context.MessageSource;
import org.springframework.context.i18n.LocaleContextHolder;
import org.springframework.context.support.ResourceBundleMessageSource;

/**
 * Localised API messages (resources/messages*.properties): German is the default language and fallback,
 * English and Ukrainian are also available. The language comes from {@link LocaleContextHolder} — for an HTTP request
 * it is set by the LocaleResolver from the {@code Accept-Language} header.
 * <p>
 * Static access is needed by classes without a Spring context (report validation, unit tests). The same
 * MessageSource is registered as the {@code messageSource} bean, so Bean Validation uses it too.
 */
public final class Messages {

	public static final Locale DEFAULT_LOCALE = Locale.GERMAN;
	public static final List<Locale> SUPPORTED_LOCALES = List.of(DEFAULT_LOCALE, Locale.ENGLISH,
			Locale.forLanguageTag("uk"));

	private static final ResourceBundleMessageSource SOURCE = createSource();

	private Messages() {
	}

	private static ResourceBundleMessageSource createSource() {
		final ResourceBundleMessageSource source = new ResourceBundleMessageSource();
		source.setBasename("messages");
		source.setDefaultEncoding(StandardCharsets.UTF_8.name());
		// unknown language — the base messages.properties (German), not the server language
		source.setFallbackToSystemLocale(false);
		return source;
	}

	public static MessageSource source() {
		return SOURCE;
	}

	/** The supported language closest to the given one (by language, ignoring country); otherwise German */
	public static Locale supported(final Locale locale) {
		if (locale == null) {
			return DEFAULT_LOCALE;
		}
		return SUPPORTED_LOCALES.stream().filter(l -> l.getLanguage().equals(locale.getLanguage())).findFirst()
				.orElse(DEFAULT_LOCALE);
	}

	/** Message in the language of the current request */
	public static String get(final String code, final Object... args) {
		return get(LocaleContextHolder.getLocale(), code, args);
	}

	/** Message in the given language; an unknown code is returned as is */
	public static String get(final Locale locale, final String code, final Object... args) {
		return SOURCE.getMessage(code, args, code, supported(locale));
	}

}
