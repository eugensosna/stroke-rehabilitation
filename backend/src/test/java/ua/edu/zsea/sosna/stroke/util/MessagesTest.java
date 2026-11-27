package ua.edu.zsea.sosna.stroke.util;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Properties;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class MessagesTest {

	private static Properties load(final String name) throws IOException {
		final Properties p = new Properties();
		try (InputStream in = MessagesTest.class.getClassLoader().getResourceAsStream(name)) {
			assertThat(in).as(name).isNotNull();
			p.load(new InputStreamReader(in, StandardCharsets.UTF_8));
		}
		return p;
	}

	@ParameterizedTest
	@ValueSource(strings = { "messages_en.properties", "messages_uk.properties" })
	void allLanguagesHaveSameKeys(final String bundle) throws IOException {
		assertThat(load(bundle).stringPropertyNames()).isEqualTo(load("messages.properties").stringPropertyNames());
	}

	@Test
	void supportedLocale_matchesByLanguage_elseGerman() {
		assertThat(Messages.supported(Locale.forLanguageTag("uk-UA"))).isEqualTo(Locale.forLanguageTag("uk"));
		assertThat(Messages.supported(Locale.US)).isEqualTo(Locale.ENGLISH);
		assertThat(Messages.supported(Locale.FRENCH)).isEqualTo(Messages.DEFAULT_LOCALE);
		assertThat(Messages.supported(null)).isEqualTo(Messages.DEFAULT_LOCALE);
	}

	@Test
	void get_translatesAndFormatsArguments() {
		assertThat(Messages.get(Locale.forLanguageTag("uk"), "rank.title.1")).isEqualTo("Новачок");
		assertThat(Messages.get(Locale.ENGLISH, "rank.title.1")).isEqualTo("Newcomer");
		assertThat(Messages.get(Locale.GERMAN, "rank.title.1")).isEqualTo("Neuling");
		// unknown language — German (the default), not the OS language
		assertThat(Messages.get(Locale.JAPANESE, "error.privacy.wrongPassword")).isEqualTo("Falsches Passwort");
		// apostrophe (’) and MessageFormat arguments
		assertThat(Messages.get(Locale.forLanguageTag("uk"), "payload.fieldRequired", "ranges"))
				.isEqualTo("Поле ranges обов’язкове");
		assertThat(Messages.get(Locale.GERMAN, "payload.fieldRange", "attempts", "0", "100000"))
				.isEqualTo("Das Feld attempts liegt außerhalb des Bereichs [0; 100000]");
		// an unknown code is returned as is
		assertThat(Messages.get(Locale.ENGLISH, "no.such.code")).isEqualTo("no.such.code");
	}

}
