# Hand Rehabilitation

**English** · [Deutsch](docs/README.de.md) · [Українська](docs/README.uk.md)

A web application for hand and finger rehabilitation after a stroke. The patient trains in front of an ordinary
webcam. Small games react to real hand movements: picking up seeds with a pinch, opening a code lock with a pointed
finger, steering a balloon by opening and closing the hand, or moving an Arkanoid paddle with the palm. All recognition
runs in the browser. The app measures every repetition and turns it into numbers a rehabilitation specialist can work
with.

![Exercise list](docs/screens/screen-exercises.png)

## Why it is useful

- **No special hardware.** A laptop or a PC with a webcam is enough. There are no gloves, sensors or controllers.
- **Privacy by design.** Hand landmarks are detected locally with MediaPipe (WASM). Camera images never leave the
  browser; only numerical metrics are stored. The GDPR features include explicit consent, data export (JSON / CSV),
  account deletion with a grace period, automatic retention, and a cookie banner without dark patterns.
- **Adapts to the patient.** A short calibration measures the patient's own range of motion. The difficulty then
  adapts with a "two up, one down" staircase, so the exercises stay achievable but not trivial.
- **Measurable progress.** Every series produces a report with attempts, success rate, amplitude, pace, rhythm,
  hold time, finger isolation and level. The profile page shows training time, day streaks, attendance and success
  charts.
- **Made for patients.** It uses large fonts and buttons, WCAG AA contrast, spoken-style hints ("move your hand
  closer to the camera") and an automatic pause when the hand leaves the frame. A series starts by itself after the
  hand has been visible for 5 seconds, and the next one after 10 seconds; the countdown can be cancelled.
- **Multilingual.** The interface and API messages are available in German (default), English and Ukrainian.
- **Specialist dashboard.** A patient can grant a rehabilitation specialist access to the results. The specialist sees the
  session journal, progress charts and tracking quality, makes a daily plan, adjusts each exercise and saves a report for
  a period (PDF, CSV). Patients are invited with a code or a link.
- **Try without an account.** In guest mode all exercises can be used and results stay in the browser.

## Exercises

| Game | Movement trained | Control |
| --- | --- | --- |
| Garden | Pinch grip (thumb + index finger) | distance between fingertips |
| Safe | Thumb opposition | touching the glowing fingertip with the thumb; the right sequence of touches opens the safe |
| Code Lock | Pointing with a straight finger | fingertip position, press by holding on a digit |
| Hot-Air Balloon | Opening and closing the hand | hand openness |
| Arkanoid / Arkanoid with bonuses | Moving the hand left and right | palm position |
| Tennis | Moving the hand up and down | palm height |
| Fruit and Sabre | Wide hand movements in all directions | palm position |
| Balloon Pop | Exact touch with both hands | index fingertips of both hands; each side of the field has its own hand, and the hands may help each other |
| Piano | Isolated finger movements | bending only the finger of the glowing key; every key plays its note, and simple public-domain melodies (Ode to Joy, Frère Jacques, Jingle Bells …) show which key comes next |

| Calibration | Garden | Series result |
| --- | --- | --- |
| ![Calibration](docs/screens/screen-calibration.png) | ![Garden](docs/screens/screen-garden.png) | ![Result](docs/screens/screen-result.png) |

The screenshots show the Ukrainian interface.

## Tech stack

- **Frontend:** Vue 3, TypeScript, Vite, Tailwind CSS 4, Pinia, vue-i18n, ApexCharts, MediaPipe Tasks Vision.
  It is based on the free [TailAdmin Vue](https://github.com/TailAdmin/vue-tailwind-admin-dashboard) template.
- **Backend:** Java 25, Spring Boot 4 (Web, Security with JWT, Data JPA, Validation, WebSocket), Liquibase,
  springdoc-openapi.
- **Database:** PostgreSQL 18 (H2 in tests).
- **Build:** Gradle (with the node-gradle plugin) and Docker Compose.

```
frontend/   Vue app: exercises, games, calibration, profile, i18n
  src/model/       kinematic model (angles, distances, 1€ filter, state machine, adaptation)
  src/exercises/   exercise engine, calibration, placement hints, reports
  src/games/       Canvas 2D game scenes
backend/    Spring Boot API: auth, exercise reports, calibration, profile/statistics, GDPR
docs/       API contracts, GDPR notes, WebSocket protocol, screenshots
```

## Getting started

### Requirements

- Docker with Docker Compose, **or**
- JDK 25 and Node.js 24 (Gradle downloads Node automatically for its own tasks)
- A browser with webcam access (Chrome, Edge or Firefox)

### Option 1: everything with Docker Compose

```bash
cp .env.example .env          # adjust passwords and ports if needed
docker compose up
```

- Frontend (Vite dev server): http://localhost:5173
- Backend API: http://localhost:8080/api, Swagger UI: http://localhost:8080/swagger-ui/index.html

### Option 2: local development

Run the backend and the frontend in two terminals:

```bash
./gradlew bootRunDev                        # backend on :8080 (profile "dev", starts PostgreSQL via Docker Compose)
cd frontend && npm install && npm run dev   # frontend on :5173, proxies /api to the backend
```

`./gradlew --parallel dev` starts both from a single command.

### Option 3: frontend only (no backend)

```bash
cd frontend
npm install
VITE_USE_MOCKS=true npm run dev
```

In this mode API calls are served by an in-browser mock adapter, which is useful for UI work. Add `?demo=1` to the URL
to replace the webcam with a synthetic hand.

### Production build

```bash
./gradlew buildFullStack      # builds the Vue app, copies it into the backend and packages the jar
java -Dspring.profiles.active=prod -jar backend/build/libs/stroke-0.0.1-SNAPSHOT.jar
```

`docker-compose.prod.yaml` together with `.env.example.prod` describes a containerised deployment. In production you
must set at least `JWT_SECRET`, the database credentials, `SPRING_ALLOWED_ORIGINS` and, if you use Google sign-in,
`GOOGLE_CLIENT_ID`. Fill in the data controller details in `frontend/src/config/privacy.ts` and have the legal texts
reviewed before going public.

### Tests

```bash
./gradlew :backend:test                       # JUnit 5 (H2 in memory)
cd frontend && npm run type-check && npx vitest run
```

## Documentation

- [Exercise API](docs/api-exercise.md) · [Profile API](docs/api-profile.md) · [Privacy API](docs/api-privacy.md)
- [GDPR implementation](docs/privacy-gdpr.md)
- [Landmarks WebSocket protocol](docs/protocol-landmarks-ws.md) (fallback server-side recognition, currently disabled)
- [Development tasks / roadmap](docs/ai-tasks/README.md)

## Contributing

Contributions are welcome: bug reports, exercise ideas, translations, code and feedback from therapists.

1. Open an issue that describes the problem or the idea before starting larger changes.
2. Fork the repository and create a branch from `main` (`feat/...`, `fix/...`).
3. Follow the project conventions:
   - Write code comments, log messages and API docs in **English**.
   - Never hard-code user-facing text. Add it to all three dictionaries: frontend `frontend/src/i18n/locales/{de,en,uk}.ts`,
     backend `backend/src/main/resources/messages{,_en,_uk}.properties`.
   - Change the database schema only through a new Liquibase changeSet, and never edit one that has already been
     applied.
   - Camera images and landmark coordinates must never be sent to or stored on the server.
4. Make sure the checks pass: `./gradlew :backend:test`, `npm run type-check`, `npx vitest run` and `npm run lint`.
5. Use short conventional commit messages (`feat: ...`, `fix: ...`, `docs: ...`) and open a pull request that
   describes what changed and how you tested it.

By submitting a contribution you agree that it is licensed under the Apache License 2.0, as stated in section 5 of
the license.

## Medical disclaimer

This software is a training aid. It is not a medical device and does not replace diagnosis or treatment by
a physician or therapist. Exercises should be agreed with a rehabilitation specialist.

## License

Licensed under the [Apache License, Version 2.0](LICENSE). Third-party notices are listed in [NOTICE](NOTICE).
