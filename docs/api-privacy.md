# API: права суб'єкта даних (GDPR)

Усі ендпойнти вимагають `Authorization: Bearer <accessToken>` і працюють лише з даними поточного користувача.
Реалізація — `rest/PrivacyResource.java`, `service/privacy/*`.

| Метод | Шлях | Опис |
|---|---|---|
| GET | `/api/user/me/privacy` | Стан згоди та запиту на видалення (`PrivacyStatus`) |
| POST | `/api/user/me/privacy/consent` | Погодитися з чинною версією Політики конфіденційності |
| GET | `/api/user/me/export?format=json` | Усі дані користувача одним JSON-файлом (ст. 15, 20) |
| GET | `/api/user/me/export?format=csv` | ZIP: `profile.csv`, `game_stats.csv`, `game_motions.csv`, `games.csv`, `exercise_series.csv`, `calibrations.csv`, `exercise_settings.csv` |
| POST | `/api/user/me/deletion-request` | Запит на видалення (ст. 17). Тіло `{"password": "...", "confirm": true}`; пароль не потрібен для акаунта Google без власного пароля. `202` + `PrivacyStatus` (видалення через `deletion-grace-days`), `204` — видалено одразу (grace = 0), `403` — невірний пароль |
| DELETE | `/api/user/me/deletion-request` | Скасувати запит до закінчення пільгового строку |

Експорт не містить хешу пароля й токенів входу. Відповіді мають `Cache-Control: no-store`.

## Зміна пароля

`PUT /api/user/me/password`, тіло `{"currentPassword": "...", "newPassword": "..."}` (новий — від 6 символів, до 72 байтів).
`200` + нові токени (як після входу); усі попередні refresh-токени відкликано, тож інші пристрої мають увійти знову,
щойно закінчиться їхній access-токен. `403` — поточний пароль неправильний, `400` — новий пароль не підходить.

Акаунт Google без пароля (`hasPassword: false` у профілі) створює його цим самим запитом без `currentPassword`. Далі можна
входити обома способами: через Google або з email і паролем.

## Реєстрація і згода

- `POST /api/auth/register` — поле `acceptPrivacy: true` обов'язкове (інакше `400`). Фіксуються
  `privacy_accepted_at` і `privacy_policy_version`.
- `POST /api/auth/google` — `{"credential": "...", "acceptPrivacy": true|false}`. Якщо акаунта ще немає і згоди
  не надано — `428 PRIVACY_CONSENT_REQUIRED`; фронтенд пропонує зареєструватися на сторінці Sign Up.

- Без згоди (`privacy_accepted_at` порожнє, напр. акаунт створив адміністратор) дані тренувань не зберігаються:
  `POST /api/exercise-series`, `/api/calibrations`, `/api/game-sessions`
  повертають `428 PRIVACY_CONSENT_REQUIRED` (`ConsentGuard`). Згода з попередньою версією політики достатня.

```ts
interface PrivacyStatus {
  privacyAcceptedAt: string | null
  privacyPolicyVersion: string | null
  currentPolicyVersion: string
  consentUpToDate: boolean
  deletionRequestedAt: string | null
  deletionScheduledAt: string | null
  deletionGraceDays: number
  inactiveUserDays: number
  inactiveAction: 'ANONYMIZE' | 'DELETE'
}
```
