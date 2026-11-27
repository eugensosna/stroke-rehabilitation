# Відповідність GDPR: що реалізовано і як налаштувати

## Cookie Consent (фронтенд)

- `src/services/consent.ts` — категорії `necessary` / `analytics` / `marketing`, рішення в `localStorage`
  (`cookie-consent`) з версією і датою; повторний запит після зміни `COOKIE_CONSENT_VERSION` або через 12 міс.
- Трекери підключаються **лише** через реєстр `TRACKERS` (`VITE_ANALYTICS_SCRIPT_URL`, `VITE_MARKETING_SCRIPT_URL`)
  і завантажуються тільки після згоди. Не додавайте `<script>` аналітики в `index.html` напряму.
- Відкликання (`rejectOptional`, `withdrawConsent`) прибирає скрипти, видаляє cookies трекера і перезавантажує сторінку.
- Банер — `components/privacy/CookieBanner.vue` (кнопки «Відхилити» і «Прийняти» однаково помітні),
  налаштування — `CookiePreferencesModal.vue`; відкриваються з бічного меню, профілю, Політики cookies.
- Сторонній вміст: YouTube — `youtube-nocookie.com` і лише за згоди/кліку; Google Identity Services завантажується
  лише після натискання кнопки входу.

## Data Minimization / Privacy by Design

- У БД зберігається лише SHA-256 refresh-токена; access-токен не зберігається; refresh-токени ротуються (`jti`).
  Міграція `1.3-02` видаляє старі токени, збережені відкрито (усі користувачі мають увійти знову).
- Логи: прибрано email при вході, токени у JWT-фільтрах, згенеровані паролі; `toString()` DTO з обліковими даними
  маскує значення; Spring Security за замовчуванням `INFO`; фронтенд маскує паролі/токени в dev-логах axios.
- Прибрано ехо-ендпойнт `POST /api/auth/test` (повертав пароль) і зайву cookie `user-token` при реєстрації.
- `/api/users/**` (крім `/api/users/profile`) — лише `ADMIN` (раніше `@PreAuthorize` не діяв).
- `JWT_SECRET` читається з оточення.

## Права користувача (DSAR)

Профіль → «Мої дані та приватність»: експорт JSON / CSV (ZIP), запит на видалення з пільговим строком і
скасуванням, повторна згода з новою версією політики, налаштування cookies, очищення даних браузера.
API — `docs/api-privacy.md`. Видалення каскадне (`AccountErasureService.delete`): токени, ігри, статистика з рухами,
серії вправ, калібрування, налаштування, користувач. Видалення адміністратором (`DELETE /api/users/{id}`) іде тим
самим шляхом.

## Строки зберігання (`stroke.privacy.*`)

| Змінна | За замовчуванням | Що робить |
|---|---|---|
| `STROKE_PRIVACY_POLICY_VERSION` | `1.0` | версія політики (синхронізуйте з `frontend/src/config/privacy.ts`) |
| `STROKE_PRIVACY_DELETION_GRACE_DAYS` | `14` | днів до фактичного видалення після запиту (`0` — одразу) |
| `STROKE_RETENTION_ENABLED` | `true` | щоденне очищення (`STROKE_RETENTION_CRON`, типово 03:30) |
| `STROKE_RETENTION_TOKENS_DAYS` | `7` | прострочені/відкликані токени видаляються фізично |
| `STROKE_RETENTION_INACTIVE_DAYS` | `730` | неактивні профілі (без входу), крім ADMIN; `0` — вимкнено |
| `STROKE_RETENTION_INACTIVE_ACTION` | `ANONYMIZE` | `ANONYMIZE` — прибрати ідентифікатори, зберегти числову статистику; `DELETE` — повне видалення |

Зверніть увагу: знеособлена статистика, прив'язана до внутрішнього id, за GDPR є псевдонімізованими даними.
Якщо вона не потрібна для досліджень, оберіть `DELETE`.

## Юридичні сторінки

`/privacy-policy`, `/cookie-policy` — **шаблони**: заповніть реквізити в `frontend/src/config/privacy.ts` і погодьте
текст із юристом. Реєстрація має явний (не позначений) чекбокс згоди з посиланням на політику, зокрема на обробку
даних про здоров'я (ст. 9(2)(a)). Для майбутніх форм (напр., зворотного зв'язку) використовуйте
`components/privacy/ConsentCheckbox.vue`.
