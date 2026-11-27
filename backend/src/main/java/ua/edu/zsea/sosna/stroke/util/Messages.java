package ua.edu.zsea.sosna.stroke.util;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;

import org.springframework.context.MessageSource;
import org.springframework.context.i18n.LocaleContextHolder;
import org.springframework.context.support.ResourceBundleMessageSource;

/**
 * Локалізовані повідомлення API (resources/messages*.properties): українська — основна мова і запасний
 * варіант, також англійська та німецька. Мова береться з {@link LocaleContextHolder} — для HTTP-запиту її
 * встановлює LocaleResolver за заголовком {@code Accept-Language}.
 * <p>
 * Статичний доступ потрібен класам без Spring-контексту (валідація звітів, модульні тести). Той самий
 * MessageSource зареєстровано як бін {@code messageSource}, тож ним користується і Bean Validation.
 */
public final class Messages {

	public static final Locale DEFAULT_LOCALE = Locale.forLanguageTag("uk");
	public static final List<Locale> SUPPORTED_LOCALES = List.of(DEFAULT_LOCALE, Locale.ENGLISH, Locale.GERMAN);

	private static final ResourceBundleMessageSource SOURCE = createSource();

	private Messages() {
	}

	private static ResourceBundleMessageSource createSource() {
		final ResourceBundleMessageSource source = new ResourceBundleMessageSource();
		source.setBasename("messages");
		source.setDefaultEncoding(StandardCharsets.UTF_8.name());
		// невідома мова — базовий messages.properties (українська), а не мова сервера
		source.setFallbackToSystemLocale(false);
		return source;
	}

	public static MessageSource source() {
		return SOURCE;
	}

	/** Підтримувана мова, найближча до заданої (за мовою без країни); інакше — українська */
	public static Locale supported(final Locale locale) {
		if (locale == null) {
			return DEFAULT_LOCALE;
		}
		return SUPPORTED_LOCALES.stream().filter(l -> l.getLanguage().equals(locale.getLanguage())).findFirst()
				.orElse(DEFAULT_LOCALE);
	}

	/** Повідомлення мовою поточного запиту */
	public static String get(final String code, final Object... args) {
		return get(LocaleContextHolder.getLocale(), code, args);
	}

	/** Повідомлення заданою мовою; невідомий код повертається як є */
	public static String get(final Locale locale, final String code, final Object... args) {
		return SOURCE.getMessage(code, args, code, supported(locale));
	}

}
