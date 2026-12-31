# Handrehabilitation

[English](../README.md) · **Deutsch** · [Українська](README.uk.md)

Eine Webanwendung für die Rehabilitation von Hand und Fingern nach einem Schlaganfall. Die Patientin oder der Patient
trainiert vor einer normalen Webcam. Kleine Spiele reagieren auf echte Handbewegungen: Samenkörner mit dem
Pinzettengriff aufnehmen, ein Zahlenschloss mit gestrecktem Finger öffnen, einen Heißluftballon durch Öffnen und
Schließen der Hand steuern oder den Arkanoid-Schläger mit der Handfläche bewegen. Die Erkennung läuft vollständig im
Browser. Die App misst jede Wiederholung und liefert Kennzahlen, mit denen eine Rehabilitationsfachkraft arbeiten kann.

![Übungsliste](screens/screen-exercises-de.png)

## Vorteile

- **Keine Spezialhardware.** Ein Laptop oder PC mit Webcam genügt. Handschuhe, Sensoren oder Controller sind nicht
  nötig.
- **Datenschutz durch Technikgestaltung.** Die Handpunkte werden lokal mit MediaPipe (WASM) erkannt. Kamerabilder
  verlassen den Browser nie; gespeichert werden nur numerische Kennwerte. Zu den DSGVO-Funktionen gehören die
  ausdrückliche Einwilligung, der Datenexport (JSON / CSV), die Kontolöschung mit Karenzzeit, automatische
  Speicherfristen und ein Cookie-Banner ohne Dark Patterns.
- **Passt sich an.** Eine kurze Kalibrierung misst den individuellen Bewegungsumfang. Danach passt sich der
  Schwierigkeitsgrad nach der Regel „zwei hoch, eins runter“ an: Die Übungen bleiben erreichbar, aber nicht trivial.
- **Messbarer Fortschritt.** Jede Serie erzeugt einen Bericht mit Versuchen, Erfolgsquote, Amplitude, Tempo, Rhythmus,
  Haltezeit, Fingerisolation und Stufe. Das Profil zeigt Trainingszeit, Tagesserien, Teilnahme und Erfolg als
  Diagramme.
- **Für Patienten gemacht.** Die App hat große Schrift und Schaltflächen, Kontraste nach WCAG AA und klare Hinweise
  („Bringen Sie die Hand näher an die Kamera“). Verlässt die Hand das Bild, pausiert die Übung automatisch.
  Eine Serie startet von selbst, sobald die Hand 5 Sekunden zu sehen ist, die nächste nach 10 Sekunden; der Countdown
  lässt sich abbrechen.
- **Mehrsprachig.** Oberfläche und API-Meldungen gibt es auf Deutsch (Standard), Englisch und Ukrainisch.
- **Ohne Konto ausprobieren.** Im Gastmodus sind alle Übungen nutzbar; die Ergebnisse bleiben im Browser.

## Übungen

| Spiel | Trainierte Bewegung | Steuerung |
| --- | --- | --- |
| Garten | Pinzettengriff (Daumen + Zeigefinger) | Abstand der Fingerspitzen |
| Zahlenschloss | Zeigen mit gestrecktem Finger | Position der Fingerspitze, Drücken durch Halten auf einer Ziffer |
| Heißluftballon | Öffnen und Schließen der Hand | Öffnungsgrad der Hand |
| Arkanoid / Arkanoid mit Boni | Handbewegung nach links und rechts | Position der Handfläche |
| Tennis | Handbewegung nach oben und unten | Höhe der Handfläche |
| Früchte und Säbel | Weite Handbewegungen in alle Richtungen | Position der Handfläche |
| Luftballons | Genaues Berühren mit beiden Händen | Zeigefingerspitzen beider Hände; jede Seite des Spielfelds hat ihre eigene Hand, die Hände dürfen einander helfen |
| Klavier | Isolierte Fingerbewegungen | nur den Finger der leuchtenden Taste beugen; jede Taste spielt ihre Note, einfache gemeinfreie Melodien (Ode an die Freude, Bruder Jakob, Hänschen klein …) zeigen die nächste Taste |

| Kalibrierung | Garten | Ergebnis der Serie |
| --- | --- | --- |
| ![Kalibrierung](screens/screen-calibration-de.png) | ![Garten](screens/screen-garden-de.png) | ![Ergebnis](screens/screen-result-de.png) |

## Technik

- **Frontend:** Vue 3, TypeScript, Vite, Tailwind CSS 4, Pinia, vue-i18n, ApexCharts, MediaPipe Tasks Vision.
  Es basiert auf der freien Vorlage [TailAdmin Vue](https://github.com/TailAdmin/vue-tailwind-admin-dashboard).
- **Backend:** Java 25, Spring Boot 4 (Web, Security mit JWT, Data JPA, Validation, WebSocket), Liquibase,
  springdoc-openapi.
- **Datenbank:** PostgreSQL 18 (H2 in den Tests).
- **Build:** Gradle (mit dem node-gradle-Plugin) und Docker Compose.

```
frontend/   Vue-App: Übungen, Spiele, Kalibrierung, Profil, i18n
  src/model/       kinematisches Modell (Winkel, Abstände, 1€-Filter, Zustandsautomat, Anpassung)
  src/exercises/   Übungs-Engine, Kalibrierung, Positionierungshinweise, Berichte
  src/games/       Spielszenen (Canvas 2D)
backend/    Spring-Boot-API: Anmeldung, Übungsberichte, Kalibrierung, Profil/Statistik, DSGVO
docs/       API-Verträge, DSGVO-Hinweise, WebSocket-Protokoll, Screenshots
```

## Start

### Voraussetzungen

- Docker mit Docker Compose **oder**
- JDK 25 und Node.js 24 (für die eigenen Aufgaben lädt Gradle Node automatisch herunter)
- Ein Browser mit Webcam-Zugriff (Chrome, Edge oder Firefox)

### Variante 1: alles mit Docker Compose

```bash
cp .env.example .env          # Passwörter und Ports bei Bedarf anpassen
docker compose up
```

- Frontend (Vite-Dev-Server): http://localhost:5173
- Backend-API: http://localhost:8080/api, Swagger UI: http://localhost:8080/swagger-ui/index.html

### Variante 2: lokale Entwicklung

Backend und Frontend in zwei Terminals starten:

```bash
./gradlew bootRunDev                        # Backend auf :8080 (Profil „dev“, startet PostgreSQL per Docker Compose)
cd frontend && npm install && npm run dev   # Frontend auf :5173, leitet /api an das Backend weiter
```

`./gradlew --parallel dev` startet beides mit einem einzigen Befehl.

### Variante 3: nur Frontend (ohne Backend)

```bash
cd frontend
npm install
VITE_USE_MOCKS=true npm run dev
```

In diesem Modus bedient ein Mock-Adapter im Browser die API-Aufrufe, praktisch für die Arbeit an der Oberfläche.
Mit `?demo=1` in der URL ersetzt eine synthetische Hand die Webcam.

### Produktions-Build

```bash
./gradlew buildFullStack      # baut die Vue-App, kopiert sie ins Backend und erstellt das JAR
java -Dspring.profiles.active=prod -jar backend/build/libs/stroke-0.0.1-SNAPSHOT.jar
```

`docker-compose.prod.yaml` beschreibt zusammen mit `.env.example.prod` den Betrieb in Containern. In Produktion müssen
mindestens `JWT_SECRET`, die Datenbank-Zugangsdaten, `SPRING_ALLOWED_ORIGINS` und, falls Sie die Google-Anmeldung
nutzen, `GOOGLE_CLIENT_ID` gesetzt sein. Tragen Sie die Angaben zum Verantwortlichen in
`frontend/src/config/privacy.ts` ein und lassen Sie die Rechtstexte vor der Veröffentlichung prüfen.

### Tests

```bash
./gradlew :backend:test                       # JUnit 5 (H2 im Speicher)
cd frontend && npm run type-check && npx vitest run
```

## Dokumentation

- [Übungs-API](api-exercise.md) · [Profil-API](api-profile.md) · [Datenschutz-API](api-privacy.md)
- [DSGVO-Umsetzung](privacy-gdpr.md)
- [WebSocket-Protokoll für Handpunkte](protocol-landmarks-ws.md) (serverseitige Ausweicherkennung, derzeit deaktiviert)
- [Entwicklungsaufgaben / Roadmap](ai-tasks/README.md)

Die Dokumente in `docs/` sind auf Ukrainisch verfasst.

## Mitmachen

Beiträge sind willkommen: Fehlerberichte, Ideen für Übungen, Übersetzungen, Code und Rückmeldungen von
Therapeutinnen und Therapeuten.

1. Eröffnen Sie vor größeren Änderungen ein Issue, das das Problem oder die Idee beschreibt.
2. Forken Sie das Repository und legen Sie einen Branch von `main` an (`feat/...`, `fix/...`).
3. Halten Sie sich an die Projektkonventionen:
   - Schreiben Sie Code-Kommentare, Log-Meldungen und API-Dokumentation **auf Englisch**.
   - Codieren Sie keine Texte für Benutzer fest. Tragen Sie sie in alle drei Wörterbücher ein: Frontend
     `frontend/src/i18n/locales/{de,en,uk}.ts`, Backend `backend/src/main/resources/messages{,_en,_uk}.properties`.
   - Ändern Sie das Datenbankschema nur über ein neues Liquibase-changeSet und bearbeiten Sie nie ein bereits
     angewendetes.
   - Kamerabilder und Koordinaten der Handpunkte dürfen nie an den Server gesendet oder dort gespeichert werden.
4. Stellen Sie sicher, dass die Prüfungen durchlaufen: `./gradlew :backend:test`, `npm run type-check`,
   `npx vitest run` und `npm run lint`.
5. Verwenden Sie kurze Commit-Nachrichten nach Konvention (`feat: ...`, `fix: ...`, `docs: ...`) und eröffnen Sie
   einen Pull Request, der beschreibt, was sich geändert hat und wie Sie es getestet haben.

Mit dem Einreichen eines Beitrags stimmen Sie zu, dass er gemäß Abschnitt 5 der Lizenz unter der Apache License 2.0
steht.

## Medizinischer Hinweis

Diese Software ist eine Trainingshilfe. Sie ist kein Medizinprodukt und ersetzt weder Diagnose noch Behandlung durch
Ärztinnen, Ärzte oder Therapeuten. Stimmen Sie die Übungen mit einer Rehabilitationsfachkraft ab.

## Lizenz

Lizenziert unter der [Apache License, Version 2.0](../LICENSE). Hinweise zu Komponenten Dritter stehen in
[NOTICE](../NOTICE).
