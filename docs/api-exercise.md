# API вправ і калібрування

Ресурси потрібні клієнту для ігрових вправ (задачі 3–4). Реалізація на бекенді:
`backend/…/rest/ExerciseResource.java`, `service/ExerciseService.java`, перевірка тіл — `service/ExercisePayloads.java`,
схема — Liquibase `db/changelog/v1.1` (таблиці `exercise_series`, `calibrations`, `exercise_settings`).
Звіт серії та діапазони калібрування зберігаються як JSON; ключові поля звіту (вправа, час, N, N_s, рівні) винесено в стовпці.
Запит, що містить поля `landmarks`, `keypoints`, `image(s)`, `frame(s)` чи `video` на будь-якому рівні, відхиляється (`400`).

Без бекенду фронтенд працює з mock-адаптером: `VITE_USE_MOCKS=true npm run dev`,
дані зберігаються в `localStorage` браузера (`frontend/src/services/mock_adapter.ts`).
Гість (без входу) завжди зберігає дані лише в браузері.

Загальне:

- базовий шлях `/api`, автентифікація `Authorization: Bearer <JWT>`, як в інших ресурсах;
- відповідь загорнута в `ApiResponse<T>` (`{ success, message, data }`), клієнт її розгортає;
- час — ISO-8601 (UTC);
- **на сервер не передаються координати ключових точок і зображення**, лише числові показники (табл. 2.2 роботи).

Типи TypeScript: `frontend/src/types/exercise.ts`.

## Ідентифікатори і одиниці

| `exerciseId` | Вправа | Керуючий показник |
|---|---|---|
| `pinch` | щипковий захват | `d2` |
| `keypad` | вказування прямим пальцем («Кодовий замок»), натискання — наближення кисті до камери | `Z` |
| `opposition` | протиставлення великого пальця («Сейф») | `d2`…`d5` (задає гра) |
| `openClose` | розкриття і стискання кисті | `O` |
| `arkanoid` | рух кисті ліворуч і праворуч («Арканоїд»); повторення — відбитий (успіх) або пропущений (невдача) м'яч | `X` |
| `arkade2` | рух кисті ліворуч і праворуч («Арканоїд з бонусами» — гра arkade2); повторення — відбитий м'яч або втрачене життя | `X` |
| `tennis` | рух руки вгору і вниз («Теніс»); повторення — один підліт м'яча до пацієнта: відбитий (успіх, зокрема з допомогою гри) або пропущений | `Y` |
| `fruits` | широкі рухи рукою («Фрукти і шабля»); повторення — один фрукт: розрізаний (успіх) або той, що впав (невдача). Бомба повторенням не є | `X` |
| `balloonPop` | точний дотик двома руками («Повітряні шарики»); повторення — один шарик: проколотий (успіх, зокрема другою рукою) або той, що вилетів чи лопнув об кактус (невдача) | `X` |
| `water` | поворот кисті («Налий склянку»); повторення — одна склянка: налита до позначки (успіх, зокрема з допомогою гри) або перелита (невдача). Недолита склянка — не помилка, її можна долити | `R` |
| `isolatedFinger` | ізольовані рухи пальців («Піаніно») | `Phi1`…`Phi5` (задає гра) |

`ControlMetric`: `d2 d3 d4 d5 O Phi1 Phi2 Phi3 Phi4 Phi5 Z X Y R`. `Z = 1 − s₀/s` — наближення кисті до камери як частка базової відстані (натискання — `Z ≥ 0,2`); `X` — горизонтальне положення центру долоні, частка ширини кадру; `Y` — висота центру долоні, частка висоти кадру (0 — низ, 1 — верх). Амплітуда `Y` — розмах центру кисті по вертикалі, тому вона містить і рух тулуба. `Z`, `X` і `Y` не калібруються.

`R` — поворот кисті навколо передпліччя, спрямованого до камери: кут лінії кісточок 5–17 у площині зображення. 0 — великий палець угорі, додатні значення — у вибраному напрямку (`rollDirection`), тому для обох рук вони читаються однаково. Амплітуда — розмах кута від готовності склянки до результату.

Серія `arkanoid` і `arkade2` триває, доки не розбито всі цеглинки (або до кнопки «Завершити»), тому `repetitionsPerSeries` і
`targetFrequencyHz` для них не діють. Кількість повторень обмежена 1000 — більше сервер не приймає.

- Відстані (`d_k`, `O`) задаються в частках масштабного множника кисті `s`.
- Кути (`Phi_k`, `R`) у **звітах серій** задаються в градусах. У **калібруванні** вони зберігаються в радіанах (одиниці моделі), щоб клієнт використовував їх без перерахунку.

---

## `POST /api/exercise-series`

Збереження звіту серії. Тіло — `SeriesReport`:

```json
{
  "exerciseId": "pinch",
  "startedAt": "2026-11-13T10:00:00.000Z",
  "attempts": 10,
  "successes": 8,
  "successRatePct": 80,
  "meanAmplitude": 0.71,
  "maxAmplitude": 0.84,
  "amplitudeUnit": "s",
  "frequencyHz": 0.25,
  "rhythmCvPct": 6.3,
  "meanHoldTimeS": 0.92,
  "meanIsolation": null,
  "ranges": [{ "metric": "d2", "xr": 0.95, "xg": 0.12 }],
  "startLevel": 2,
  "endLevel": 4,
  "activeDurationMin": 2.6,
  "detectionRatePct": 97.4,
  "trackingMode": "local",
  "meanFps": 29.7,
  "repetitions": [
    {
      "index": 1,
      "target": null,
      "metric": "d2",
      "startS": 1.04,
      "goalS": 1.83,
      "endS": 3.9,
      "success": true,
      "level": 2,
      "amplitude": 0.79,
      "holdTimeS": 1.12,
      "isolation": null,
      "pausedBefore": false,
      "jointAnglesDeg": [[12.1, 20.4], [8.3, 15.0, 9.9], [5.1, 7.4, 6.0], [6.0, 8.2, 7.7], [7.9, 9.1, 8.0]]
    }
  ]
}
```

| Поле | Табл. 2.2 | Примітка |
|---|---|---|
| `attempts`, `successes` | N, N_s | |
| `successRatePct` | N_s/N, % | `null`, якщо N = 0 |
| `meanAmplitude`, `maxAmplitude` | Ā, A_max | градуси (`amplitudeUnit: "deg"`), частки s (`"s"`) частки відстані до камери (`"depth"`, вправа `keypad`) або частки ширини кадру (`"frame"`, вправи `arkanoid`, `arkade2`, `fruits`, `balloonPop`) чи його висоти (`"frame"`, вправа `tennis`) |
| `assistedCount` | — | необов'язкове, лише `tennis`, `fruits`, `balloonPop` і `water`: скільки з `successes` виконано з допомогою (для `fruits` — фрукт під парашутом, для `balloonPop` — прокол рукою іншого боку) |
| `playingHand` | — | необов'язкове, лише `tennis`, `fruits` і `water`: рука, якою грали, — `left` / `right` |
| `meanFillError` | — | необов'язкове, лише `water`: середній модуль `fillError` повторень, частка склянки |
| `endReason` | — | необов'язкове, лише `fruits`: `completed` — усі фрукти, `bomb` — розрізано бомбу, `stopped` — кнопка «Завершити». Серію, закінчену бомбою, порівнюють з іншими за `successRatePct`, а не за кількістю |
| `helperShare` | — | необов'язкове, лише `fruits`: частка активного часу з помічником, % |
| `sides.left`, `sides.right` | — | необов'язкове, лише `balloonPop`: `attempts` — шариків цього боку, `own` — проколото своєю рукою, `assisted` — другою рукою; `meanReachTimeS`, `meanPathEfficiency` — середні за проколами своєю рукою, `null` — даних немає. Різниця між руками — головний результат цієї вправи |
| `frequencyHz` | f, Гц | `null` при M < 3 |
| `rhythmCvPct` | V, % | `null` при M < 3 |
| `meanHoldTimeS` | t̄_h, с | за успішними спробами |
| `meanIsolation` | Ī_k | лише для `isolatedFinger`, інакше `null` |
| `ranges[]` | x_r, x_g | для кожного показника, що використовувався в серії |
| `startLevel`, `endLevel` | L | |
| `activeDurationMin` | тривалість активної роботи, хв | без пауз через втрату кисті |
| `detectionRatePct` | частка кадрів з кистю, % | |
| `trackingMode`, `meanFps` | режим і частота обробки | `local` / `remote`, кадр/с |
| `repetitions[]` | деталізація | моменти t_s, t_m, t_e від початку серії; кути суглобів у момент найбільшого u (для аналізу фахівцем); `assisted` (необов'язкове, лише `tennis`, `fruits`, `balloonPop` і `water`) — повторення зараховано з допомогою гри, рівень від нього не підвищується; `amplitudeY` (необов'язкове, лише `fruits` і `balloonPop`) — розмах центру кисті по вертикалі, частка висоти кадру. Поля `balloonPop` — нижче |

`jointAnglesDeg` — 5 масивів для пальців 1..5: для великого [МФС, МФ], для інших [МФС, ПМФС, ДМФС].

Необов'язкові поля повторення, лише `balloonPop`:

| Поле | Зміст |
|---|---|
| `side` | бік шарика: `left` / `right` |
| `hand` | рука, якою проколото: `left` / `right`; `null` — не проколото. Амплітуда повторення — рух цієї руки, а для невдачі — руки з боку шарика; `startS` — попередній результат тієї самої руки, тому повторення різних рук перекриваються в часі |
| `failReason` | `missed` — вилетів за верхню межу, `cactus` — лопнув об кактус |
| `reachTimeS` | час від появи шарика до проколу, с |
| `pathEfficiency` | пряма відстань, поділена на пройдений вістрям шлях, 0–1. Шлях рахується від появи шарика або, якщо пізніше, від попереднього проколу цією рукою чи її появи в кадрі; `null` — пряма відстань надто мала (шарик сам прилетів до руки) |

Необов'язкові поля повторення, лише `water`:

| Поле | Зміст |
|---|---|
| `fillError` | рівень води мінус позначка, частка склянки: додатне — забагато, від'ємне — замало |
| `pourCount` | скільки разів вмикався струмінь: 1 — налито за один раз, більше — доливання |

Відповідь `201` — `SeriesRecord` (те саме + `id`, `savedAt`).

## `GET /api/exercise-series/my`

Серії поточного пацієнта від нових до старих: `SeriesRecord[]`. Їх використовує клієнт:

- рівень першої спроби наступного сеансу — `endLevel − 1` останньої серії цієї вправи;
- скорочене калібрування — `amplitude` повторень останнього сеансу (`repetitions[]`).

Можна обмежити кількість параметрами `?limit=` і `?from=` (необов'язкові).

## `GET /api/calibrations/latest`

Останнє калібрування пацієнта — `CalibrationRecord`, або `data: null` (чи `404`), якщо його не було:

```json
{
  "id": 17,
  "createdAt": "2026-11-13T09:58:00.000Z",
  "kind": "full",
  "ranges": {
    "O":    { "xr": 1.21, "xg": 2.05, "unavailable": false },
    "d2":   { "xr": 0.98, "xg": 0.14, "unavailable": false },
    "Phi3": { "xr": 0.12, "xg": 3.95, "unavailable": false },
    "Phi5": { "xr": 0.10, "xg": 0.31, "unavailable": true }
  }
}
```

`unavailable: true` — діапазон менший за Δx_min. Вправа з цим показником недоступна, і про це треба повідомити фахівця.

Поворот `R` калібрується окремо для кожної руки й напряму, ключі: `R_right_inward`, `R_left_inward`, `R_right_outward`, `R_left_outward`
(`inward` — у бік іншої руки, `outward` — від неї). Якщо ключа немає (старі калібрування), діє типовий діапазон 0–0,7 рад, а гра пропонує пройти
один крок `rotate`. Повне калібрування записує одну руку, діапазони `R_*` інших рук і напрямів клієнт переносить із попереднього.

## `POST /api/calibrations`

Збереження результату калібрування: тіло `CalibrationRecord` без `id`, відповідь `201` з `id`.

> У задачі був згаданий шлях `POST /api/calibrations/latest`. Пропонуємо `POST /api/calibrations`: створюється новий запис
> історії (динаміка діапазону — показник прогресу), а `GET …/latest` повертає останній.

## `GET /api/exercise-settings/my`

Налаштування, які задає фахівець з реабілітації (задача 5). Якщо їх немає, сервер повертає `404`,
і клієнт використовує типові значення (`DEFAULT_EXERCISE_SETTINGS`).
Записує їх фахівець через `PUT /api/v1/patients/{id}/exercise-configs` (нижче).

```json
{
  "exercises": ["pinch", "opposition", "openClose", "isolatedFinger", "keypad", "arkanoid", "arkade2", "tennis", "fruits", "balloonPop", "water"],
  "repetitionsPerSeries": 10,
  "levels": {
    "Lmin": 1, "Lmax": 10,
    "thetaG1": 0.5, "dTheta": 0.05,
    "tHold1": 0.5, "dTHold": 0.15,
    "tMax1": 8, "dTMax": 0.5, "tMaxMin": 2
  },
  "isolationMin": { "1": 0.6, "2": 0.6, "3": 0.4, "4": 0.4, "5": 0.5 },
  "dxMin": { "distance": 0.15, "openness": 0.15, "flexion": 0.35, "roll": 0.35 },
  "rollDirection": "inward",
  "dxMinByMetric": { "d2": 0.2, "Phi5": 0.3 },
  "targetFrequencyHz": 0.25,
  "perExercise": {
    "pinch": { "repetitionsPerSeries": 6, "targetFrequencyHz": 0.2, "levels": { "Lmin": 1, "…": "усі поля levels" } }
  }
}
```

| Поле | Зміст |
|---|---|
| `levels.Lmin`, `Lmax` | межі рівня складності |
| `thetaG1`, `dTheta` | θ_g(L) = θ_g,1 + (L − 1)·Δθ (не більше 1) |
| `tHold1`, `dTHold` | час утримання t_h(L), с |
| `tMax1`, `dTMax`, `tMaxMin` | допустимий час спроби T_max(L), с, з нижньою межею |
| `isolationMin` | I_min,k для пальців 1..5 |
| `dxMin` | Δx_min: частки s для відстаней і розкриття, радіани для кутів. `roll` (поворот кисті) необов'язкове, типово 0,35; діапазон повороту порівнюється в цілих градусах |
| `rollDirection` | необов'язкове: куди нахиляється глечик у грі `water` — `inward` (типово, у бік іншої руки) або `outward` |
| `dxMinByMetric` | необов'язкове: Δx_min окремого показника (`d2`…`d5`, `O`, `Phi1`…`Phi5`, `R`) замість значення `dxMin` за видом |
| `targetFrequencyHz` | рекомендований темп; у вправі «Повітряна куля» також задає появу перешкод |
| `perExercise` | необов'язкове: власні `repetitionsPerSeries`, `targetFrequencyHz` і `levels` вправи; без них діють спільні значення (для `fruits` і `balloonPop` типово 30 повторень) |

Поріг вихідного положення θ_r = 0,2 (гістерезис 0,08) не налаштовується, тому умову `0 < θ_r < θ_g ≤ 1` забезпечує межа
`0,3 ≤ thetaG1 ≤ 1`. Також перевіряється `Lmin ≤ Lmax`, `tMaxMin ≤ tMax1` і те, що на найвищому рівні утримання коротше за час спроби.

Доступність вправи (`unavailable`) перераховується за чинним Δx_min, тож після його зміни повторне калібрування не потрібне.

---

# API кабінету фахівця

Реалізація: `rest/TherapistResource.java`, `rest/MyTherapistsResource.java`, `service/TherapistService.java`,
`service/TherapistInvitationService.java`, `service/ExercisePlanService.java`, `service/PatientMonitor.java`;
схема — Liquibase `db/changelog/v1.4`, `v1.5`. Типи TypeScript: `frontend/src/types/therapist.ts`.

Ролі: `PATIENT`, `SPECIALIST`, `ADMIN`. Доступ до даних відкриває **сам пацієнт** (дані про здоров'я, ст. 9 GDPR), і він же може
його закрити. Роль `SPECIALIST` призначає адміністратор.

## Ресурси пацієнта

| Запит | Зміст |
|---|---|
| `GET /api/v1/patients/me/specialists` | фахівці, яким пацієнт відкрив доступ: `{ id, fullName, email, assignedAt }[]` |
| `POST /api/v1/patients/me/specialists` | відкрити доступ за email фахівця, тіло `{ "email": "…" }`, відповідь `201` |
| `DELETE /api/v1/patients/me/specialists/{specialistId}` | закрити доступ, відповідь `204` |
| `GET /api/v1/invitations/{code}` | хто запрошує: `{ specialistName, expiresAt }`; доступу не відкриває |
| `POST /api/v1/invitations/{code}/accept` | прийняти запрошення і відкрити доступ, відповідь `201` |
| `GET /api/v1/patients/me/plan?date=YYYY-MM-DD` | план на день |

## Ресурси фахівця (роль `SPECIALIST`)

| Запит | Зміст |
|---|---|
| `GET /api/v1/specialists/patients?tz=` | перелік пацієнтів з підсумками за 7 днів; `tz` — часовий пояс для підрахунку днів |
| `GET /api/v1/specialists/patients/{id}?tz=` | підсумок одного пацієнта |
| `POST /api/v1/specialists/invitations` | нове запрошення: `{ code, expiresAt }`, відповідь `201` |
| `GET /api/v1/patients/{id}/sessions?from=&to=&exercise=` | серії (`SeriesRecord[]`) від нових до старих, не більше 1000 |
| `GET /api/v1/patients/{id}/calibrations` | історія калібрувань від старих до нових |
| `GET /api/v1/patients/{id}/exercise-configs` | налаштування; `404` — ще не задано, діють типові |
| `PUT /api/v1/patients/{id}/exercise-configs` | зберегти налаштування (повний набір полів) |
| `GET /api/v1/patients/{id}/plan?date=YYYY-MM-DD` | план, що діє в цей день |
| `PUT /api/v1/patients/{id}/plan?tz=` | зберегти план |

Користувач без ролі `SPECIALIST` отримує `403`. Для пацієнта, який не відкрив доступ, відповідь `404`,
щоб фахівець не міг дізнатися, чи існує такий обліковий запис.

### Запрошення

Код — 8 символів без схожих (`0/O`, `1/I/L`), діє 72 години для одного пацієнта; регістр, пробіли й дефіси не враховуються.
У БД зберігається лише SHA-256 коду. Посилання має вигляд `/invite/{code}`: пацієнт входить або реєструється, бачить ім'я фахівця
і сам вирішує, чи відкрити доступ. Неправильний, використаний або прострочений код — `404`.

### План

```json
{ "date": "2026-12-04", "items": [{ "exerciseId": "pinch", "series": 2 }, { "exerciseId": "openClose", "series": 1 }] }
```

План діє щодня з `date` до дати наступного плану; порожній `items` — відпочинок. Минулі дні змінити не можна (`400`).
У відповіді `GET` поле `date` — з якого дня діє план, `null` — плану ще немає. Повторення і темп беруться з налаштувань вправи.

### `PatientSummary`

`id, fullName, email, assignedAt, lastSeriesAt, sessionsLast7Days, seriesLast7Days, plannedLast7Days, plannedDoneLast7Days,
successRatePct, calibration, alerts`. Сеансом вважається день, у який була хоча б одна серія. Виконані за планом серії рахуються
для кожного дня і вправи окремо: зайві серії однієї вправи не замінюють іншу.

`alerts[]` — `{ type, exercises, value }`, обчислюються під час запиту:

| `type` | Умова | `value` |
|---|---|---|
| `EXERCISE_UNAVAILABLE` | діапазон усіх показників призначеної вправи менший за Δx_min | — |
| `INACTIVE` | 3 дні або більше без занять | днів |
| `PLAN_MISSED` | за попередні 6 днів виконано менш ніж 50 % плану | виконано, % |
| `SUCCESS_DROP` | частка успіху за 7 днів нижча за попередній тиждень на 20 в. п. або більше (від 20 спроб у кожному) | в. п. |

### Якість відстеження і звіт (клієнт)

Серія має низьку якість, якщо кисть виявлено менш ніж на 80 % кадрів або частота обробки нижча за 15 кадр/с
(`MIN_DETECTION_PCT`, `MIN_FPS` у `frontend/src/utils/journal.ts`). Звіт за період — `/therapist/patients/{id}/report`:
CSV або PDF через вікно друку браузера.

Межі значень налаштувань перевіряє `ExercisePayloads.validateSettings`; такі самі межі у формі — `frontend/src/utils/settingsForm.ts`.

# Користувачі (роль `ADMIN`)

Сторінка `/admin/users`. Реалізація — `rest/UserResource.java`, `service/UserServiceImpl.java`.

| Запит | Зміст |
|---|---|
| `GET /api/users` | `{ id, fullName, email, role, authProvider, registeredAt, lastLoginAt }[]`, без знеособлених акаунтів |
| `POST /api/users` | створити: `{ fullName, email, password, role }`, відповідь `201`; `409` — email зайнятий |
| `PUT /api/users/{id}/role` | змінити роль (нижче); власну роль змінити не можна — `400` |
| `PUT /api/users/{id}/password` | задати новий пароль: `{ newPassword }` (від 6 символів), відповідь `204`; refresh-токени користувача відкликано. Власний пароль — лише в профілі (`400`) |

## `PUT /api/users/{id}/role` (роль `ADMIN`)

Тіло `{ "role": "SPECIALIST" }` (`ADMIN`, `PATIENT`, `SPECIALIST`), відповідь `204`. Якщо користувач перестає бути фахівцем, його зв'язки
з пацієнтами і запрошення видаляються. Нова роль потрапляє в маркер доступу після повторного входу.
