package ua.edu.zsea.sosna.stroke.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

import lombok.Getter;
import lombok.Setter;

/**
 * Налаштування захисту персональних даних (GDPR): версія Політики конфіденційності, строки зберігання та
 * видалення. Значення за замовчуванням — безпечні: очищення увімкнене.
 */
@Getter
@Setter
@ConfigurationProperties("stroke.privacy")
public class PrivacyProperties {

	/** Поточна версія Політики конфіденційності; згода зберігається разом із нею */
	private String policyVersion = "1.0";

	/** Пільговий строк між запитом на видалення і фактичним видаленням, днів (0 — одразу) */
	private int deletionGraceDays = 14;

	private Retention retention = new Retention();

	@Getter
	@Setter
	public static class Retention {

		/** Чи запускати планове очищення */
		private boolean enabled = true;

		/** Розклад очищення (cron Spring) */
		private String cron = "0 30 3 * * *";

		/** Скільки днів зберігати прострочені/відкликані токени входу */
		private int expiredTokensDays = 7;

		/** Профіль без входів довше за цей строк вважається неактивним, днів (0 — не чистити) */
		private int inactiveUserDays = 730;

		/** Що робити з неактивним профілем */
		private InactiveAction inactiveAction = InactiveAction.ANONYMIZE;
	}

	public enum InactiveAction {
		/** Видалити персональні дані, зберегти знеособлену числову статистику */
		ANONYMIZE,
		/** Видалити акаунт з усіма даними */
		DELETE
	}
}
