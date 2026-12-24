# API профілю користувача

Усі запити — від імені поточного користувача (заголовок `Authorization: Bearer <access token>`).
Без токена — `401`.

**Сесія** — одна серія ігрової вправи (`exercise_series`) або один сеанс аркадної гри (`game_stats`).
**Спроба / успіх** — є лише у вправ; аркадні ігри мають час і кількість сесій, але не мають відсотка успіху.

| Метод | Шлях | Призначення |
|---|---|---|
| `GET` | `/api/user/profile` | Профіль і статус |
| `PATCH` | `/api/user/profile` | Часткове оновлення профілю |
| `GET` | `/api/user/stats?period=30d&tz=Europe/Kyiv` | KPI за весь час і дані графіків за період |
| `GET` | `/api/public/warship` | Чи увімкнено сторінку «Warship» на сервері (без входу, для гостей) |
| `GET` | `/api/user/warship?tz=Europe/Kyiv` | Чи показувати сьогодні сторінку «Warship», звільнення, квитанція |
| `POST` | `/api/user/warship/shown` | Сторінку «Warship» показано — сьогодні більше не показувати |
| `POST` | `/api/user/warship/proof` | Додати квитанцію про донат на перевірку |

---

## GET /api/user/profile

```json
{
  "id": 10001,
  "email": "olena@example.com",
  "name": "olena_k",
  "fullName": "Олена Коваленко",
  "bio": "Відновлюю моторику правої руки після інсульту. Займаюся щоранку.",
  "avatar": "preset:owl",
  "authProvider": "GOOGLE",
  "hasPassword": false,
  "role": "PATIENT",
  "registeredAt": "2026-09-02T08:15:00Z",
  "rank": {
    "level": 3,
    "title": "Активний",
    "playTimeMin": 512.4,
    "nextLevelMin": 900,
    "progressPct": 34
  }
}
```

| Поле | Тип | Опис |
|---|---|---|
| `name` | `string \| null` | Нікнейм, 3–30 символів: літери, цифри, пробіл, `_ . -`; унікальний без урахування регістру |
| `fullName` | `string` | Ім'я, 2–100 символів |
| `bio` | `string \| null` | Про себе, до 300 символів |
| `avatar` | `string \| null` | `"preset:<id>"` (`fox`, `owl`, `cat`, `bear`, `panda`, `rabbit`, `turtle`, `lion`) або data URL `data:image/(png\|jpeg\|webp);base64,...` до 400 000 символів |
| `authProvider` | `"LOCAL" \| "GOOGLE"` | Як створено обліковий запис |
| `hasPassword` | `boolean` | `false` — акаунт Google, для якого ще не створено пароль |
| `registeredAt` | ISO 8601 | Дата реєстрації |
| `rank` | об'єкт | Статус за загальним часом тренувань |

Рівні `rank` (поріг загального часу, хв): 1 «Новачок» — 0, 2 «Початківець» — 60, 3 «Активний» — 300,
4 «Наполегливий» — 900, 5 «Досвідчений» — 1800, 6 «Майстер» — 3600. Для найвищого рівня
`nextLevelMin = null`, `progressPct = 100`.

## PATCH /api/user/profile

Передаються лише поля, які змінюються. `null` або відсутнє поле — без змін; `""` у `bio` чи `avatar` —
очистити. Рядки обрізаються від пробілів.

```json
{ "name": "olena_k", "bio": "Новий опис", "avatar": "data:image/webp;base64,UklGR..." }
```

Відповідь `200` — оновлений профіль (як у `GET`).

Помилки (тіло формує error-handling-spring-boot-starter; фронтенд показує `fieldErrors[0].message`, інакше `message`).
Тексти `message` — мовою із заголовка `Accept-Language` (`de`, `en`, `uk`; без заголовка або для іншої мови —
німецька; словники `backend/src/main/resources/messages*.properties`). Нижче — приклади українською (`Accept-Language: uk`):

| Код | Коли | Тіло |
|---|---|---|
| `400` | Порушено обмеження полів | `{"code":"VALIDATION_FAILED","fieldErrors":[{"property":"name","message":"Нікнейм має містити від 3 до 30 символів"}]}` |
| `400` | Аватар не є PNG/JPEG/WebP або вміст не відповідає типу | `{"message":"Вміст файлу не відповідає формату зображення", ...}` |
| `409` | Нікнейм зайнятий | `{"message":"Цей нікнейм уже зайнятий", ...}` |

Фронтенд перед відправленням перевіряє файл (PNG/JPEG/WebP, до 5 МБ), обрізає його до квадрата
і зменшує до 256 × 256, тож data URL зазвичай займає 15–40 КБ.

## GET /api/user/stats

| Параметр | Значення | Типово |
|---|---|---|
| `period` | `7d`, `30d`, `all` | `30d` |
| `tz` | ідентифікатор IANA, напр. `Europe/Kyiv` | `UTC` |

Дні рахуються в часовому поясі `tz`. `daily` містить **кожен** день періоду (дні без занять — нулі);
для `all` період починається з дня першої сесії (для нового користувача — лише сьогодні).

```json
{
  "period": "7d",
  "timezone": "Europe/Kyiv",
  "from": "2026-11-08",
  "to": "2026-11-14",
  "totals": {
    "playTimeMin": 512.4,
    "sessions": 64,
    "activeDays": 31,
    "currentStreakDays": 5,
    "longestStreakDays": 12,
    "attempts": 1480,
    "successes": 1126,
    "successRatePct": 76.1
  },
  "summary": {
    "playTimeMin": 96.5,
    "sessions": 12,
    "activeDays": 6,
    "attempts": 290,
    "successes": 231,
    "successRatePct": 79.7
  },
  "daily": [
    { "date": "2026-11-08", "sessions": 2, "playTimeMin": 18.0, "attempts": 48, "successes": 37 },
    { "date": "2026-11-09", "sessions": 0, "playTimeMin": 0.0, "attempts": 0, "successes": 0 },
    { "date": "2026-11-10", "sessions": 3, "playTimeMin": 22.5, "attempts": 70, "successes": 55 },
    { "date": "2026-11-11", "sessions": 1, "playTimeMin": 9.0, "attempts": 25, "successes": 21 },
    { "date": "2026-11-12", "sessions": 2, "playTimeMin": 15.0, "attempts": 47, "successes": 38 },
    { "date": "2026-11-13", "sessions": 2, "playTimeMin": 16.0, "attempts": 50, "successes": 40 },
    { "date": "2026-11-14", "sessions": 2, "playTimeMin": 16.0, "attempts": 50, "successes": 40 }
  ],
  "weekday": [
    { "weekday": 1, "sessions": 3 },
    { "weekday": 2, "sessions": 1 },
    { "weekday": 3, "sessions": 2 },
    { "weekday": 4, "sessions": 2 },
    { "weekday": 5, "sessions": 2 },
    { "weekday": 6, "sessions": 2 },
    { "weekday": 7, "sessions": 0 }
  ],
  "byGame": [
    { "gameId": "keypad", "kind": "exercise", "sessions": 5, "playTimeMin": 41.0, "attempts": 140, "successes": 118, "successRatePct": 84.3 },
    { "gameId": "pinch", "kind": "exercise", "sessions": 4, "playTimeMin": 30.5, "attempts": 150, "successes": 113, "successRatePct": 75.3 },
    { "gameId": "arkade", "kind": "arcade", "sessions": 3, "playTimeMin": 25.0, "attempts": 0, "successes": 0, "successRatePct": null }
  ]
}
```

| Блок | Призначення на сторінці |
|---|---|
| `totals` | KPI-картки: загальний час, сесії й активні дні, серія днів поспіль, успішність. Завжди за весь час |
| `summary` | Підсумок обраного періоду над графіками |
| `daily[].sessions`, `weekday` | Графік відвідуваності (за датами або за днями тижня, 1 — понеділок) |
| `daily[].playTimeMin` | Графік витраченого часу |
| `byGame` | Графік успішності: успіхи / невдачі та відсоток за кожною грою |

`currentStreakDays` не переривається, якщо сьогодні ще не займалися, але займалися вчора.
`successRatePct = null`, якщо спроб не було. Час — з поля `activeDurationMin` звіту серії
(без пауз), а якщо його немає — від початку серії до збереження; для аркадних ігор — `duration`.

### Новий користувач (empty state)

```json
{
  "period": "30d", "timezone": "Europe/Kyiv", "from": "2026-10-16", "to": "2026-11-14",
  "totals": { "playTimeMin": 0, "sessions": 0, "activeDays": 0, "currentStreakDays": 0, "longestStreakDays": 0, "attempts": 0, "successes": 0, "successRatePct": null },
  "summary": { "playTimeMin": 0, "sessions": 0, "activeDays": 0, "attempts": 0, "successes": 0, "successRatePct": null },
  "daily": [ { "date": "2026-10-16", "sessions": 0, "playTimeMin": 0, "attempts": 0, "successes": 0 } ],
  "weekday": [ { "weekday": 1, "sessions": 0 } ],
  "byGame": []
}
```
(у `daily` — 30 днів, у `weekday` — 7 записів, тут скорочено)

## Сторінка «Warship» і квитанція про донат

Браузерам, у списку мов яких є російська, після результату першого повторення в грі через 3 с відкривається
сторінка `/warship` (мову перевіряє фронтенд). Гостю — у кожній грі; користувачу, що увійшов, — не частіше
ніж раз на день (за його часовим поясом) і ніколи після того, як адміністратор прийняв квитанцію про донат.

Налаштування сервера `stroke.warship.enabled` (змінна середовища `STROKE_WARSHIP_ENABLED`, типово `true`):
`false` — сторінка не показується нікому (ні гостям, ні користувачам), картка квитанції в профілі прихована.

### GET /api/public/warship

Без входу: гість не має облікового запису, тому фронтенд питає тут перед переходом на сторінку.

```json
{ "enabled": true }
```

### GET /api/user/warship?tz=Europe/Kyiv

```json
{
  "enabled": true,
  "exempt": false,
  "showToday": true,
  "proof": {
    "status": "PENDING",
    "fileName": "receipt.png",
    "comment": "monobank 500 UAH",
    "submittedAt": "2026-12-07T10:00:00Z",
    "decidedAt": null
  }
}
```
- `enabled` — сторінку увімкнено на сервері (`STROKE_WARSHIP_ENABLED`);
- `exempt` — адміністратор прийняв донат: сторінка не показується ніколи;
- `showToday` — сторінку сьогодні ще не показували (і `enabled = true`, `exempt = false`);
- `proof` — остання квитанція або `null`; `status`: `PENDING`, `APPROVED`, `REJECTED`. Сам файл не повертається.

Невідомий `tz` — `400`.

### POST /api/user/warship/shown

Фронтенд викликає його, коли відкриває сторінку `/warship`. Відповідь — `204`.

### POST /api/user/warship/proof

```json
{ "fileName": "receipt.png", "dataUrl": "data:image/png;base64,...", "comment": "monobank 500 UAH" }
```
- файл — JPG, PNG, WebP або PDF до 2 МБ як data URL; тип перевіряється і за першими байтами файлу (`400`);
- `comment` — до 500 символів, необовʼязковий;
- нова квитанція замінює попередню (що чекає на перевірку або відхилену); після підтвердження — `409`.

Відповідь — `proof` у форматі вище, зі статусом `PENDING`.

### Адміністратор (роль `ADMIN`)

| Метод | Шлях | Призначення |
|---|---|---|
| `GET` | `/api/users/donation-proofs` | Квитанції, що чекають на перевірку, найстаріші першими |
| `GET` | `/api/users/donation-proofs/{userId}/file` | Файл квитанції: `{ fileName, contentType, dataUrl }` |
| `POST` | `/api/users/donation-proofs/{userId}/approve` | Прийняти: користувач грає без сторінки «Warship» |
| `POST` | `/api/users/donation-proofs/{userId}/reject` | Відхилити: користувач може додати іншу квитанцію |
| `PUT` | `/api/users/{id}/warship-exempt` | `{ "exempt": true }` — увімкнути або вимкнути звільнення вручну |

Після рішення (`approve` або `reject`) файл квитанції видаляється, лишаються статус і дати. Повторне
рішення — `409`. У списку `GET /api/users` є поле `warshipExempt`.

## Mock-режим фронтенду

З `VITE_USE_MOCKS=true` ці запити обслуговує `src/services/mock_adapter.ts` даними з
`src/mocks/profile.ts`: детермінований профіль і статистика за 120 днів. Зміни профілю
зберігаються в `localStorage`. Порожній стан можна побачити, додавши `?empty=1` до адреси сторінки профілю.
