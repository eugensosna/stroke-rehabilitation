<script setup lang="ts">
// Datenschutzerklärung auf Deutsch (DSGVO Art. 13–14). Angaben und Speicherfristen — src/config/privacy.ts.
import { CONTROLLER, RETENTION } from '@/config/privacy'
import { useConsent } from '@/services/consent'

const { openPreferences } = useConsent()
const inactiveYears = Math.round(RETENTION.inactiveUserDays / 365)
</script>

<template>
  <h2>1. Wer Ihre Daten verarbeitet</h2>
  <p>
    Verantwortlicher: {{ CONTROLLER.name }}, {{ CONTROLLER.address }}. E-Mail für Datenschutzanfragen:
    {{ CONTROLLER.email }}. {{ CONTROLLER.dpo }}.
  </p>

  <h2>2. Welche Daten wir erheben</h2>
  <p>Wir erheben nur, was für den Betrieb des Handrehabilitationsdienstes erforderlich ist:</p>
  <ul>
    <li><b>Kontodaten:</b> E-Mail, Name, Passwort (nur als kryptografischer Hash gespeichert), Anmeldeart (Passwort oder Google).</li>
    <li><b>Profildaten (freiwillig):</b> Spitzname, kurze Angaben über Sie, Avatar.</li>
    <li>
      <b>Trainingsergebnisse (Gesundheitsdaten):</b> numerische Kennwerte aus Übungen und Spielen — Anzahl der Versuche,
      Amplitude, Geschwindigkeit und Dauer der Bewegungen, Schwierigkeitsstufen, Kalibrierungsbereiche.
    </li>
    <li><b>Technische Daten:</b> Datum der Registrierung und der letzten Anmeldung, Datum der Einwilligung und Version dieser Erklärung.</li>
  </ul>
  <p>
    <b>Kamerabilder werden weder übertragen noch gespeichert.</b> Die Handerkennung läuft in Ihrem Browser; an den Server
    werden nur die berechneten numerischen Kennwerte gesendet. Aktiviert der Administrator die serverseitige Erkennung,
    werden die Bilder im Arbeitsspeicher verarbeitet und nicht aufgezeichnet.
  </p>

  <h2>3. Zwecke und Rechtsgrundlagen der Verarbeitung</h2>
  <ul>
    <li>Bereitstellung des Dienstes und Führung des Kontos — Vertragserfüllung (Art. 6 Abs. 1 lit. b DSGVO).</li>
    <li>
      Verarbeitung der Trainingsergebnisse als Gesundheitsdaten — Ihre ausdrückliche Einwilligung (Art. 9 Abs. 2 lit. a
      DSGVO), die Sie bei der Registrierung erteilen.
    </li>
    <li>Sicherheit des Dienstes (Schutz der Anmeldung, Fehlerprotokolle ohne Passwörter und Token) — berechtigtes Interesse (Art. 6 Abs. 1 lit. f).</li>
    <li>Analyse und Inhalte Dritter — nur mit Ihrer Cookie-Einwilligung (Art. 6 Abs. 1 lit. a).</li>
  </ul>

  <h2>4. An wen wir Daten weitergeben</h2>
  <ul>
    <li>An den Hosting- und den Datenbankanbieter — als Auftragsverarbeiter auf Vertragsgrundlage (Art. 28 DSGVO).</li>
    <li>An Google — nur wenn Sie die Anmeldung mit Google wählen (wir erhalten Ihre E-Mail-Adresse und Ihren Namen).</li>
    <li>An die Rehabilitationsfachkraft, die Ihr Training betreut — sofern diese Funktion aktiviert ist.</li>
  </ul>
  <p>Wir verkaufen keine personenbezogenen Daten und nutzen sie nicht für Werbung.</p>

  <h2>5. Speicherdauer</h2>
  <ul>
    <li>Kontodaten und Trainingsergebnisse — solange das Konto aktiv ist.</li>
    <li>
      Nach einem Löschantrag — {{ RETENTION.deletionGraceDays }} Tage (damit Sie es sich anders überlegen können), danach
      werden die Daten endgültig gelöscht.
    </li>
    <li>
      Wenn Sie sich länger als {{ inactiveYears }} Jahre nicht angemeldet haben, wird das Profil automatisch anonymisiert:
      E-Mail, Name, Avatar und andere Kennungen werden gelöscht.
    </li>
    <li>Abgelaufene Anmelde-Token — bis zu {{ RETENTION.expiredTokensDays }} Tage nach Ablauf.</li>
  </ul>

  <h2>6. Ihre Rechte</h2>
  <p>Sie haben das Recht:</p>
  <ul>
    <li>auf Auskunft über Ihre Daten und eine Kopie in maschinenlesbarem Format (Art. 15, 20) — Schaltflächen „JSON“ und „CSV“ im Profil;</li>
    <li>auf Berichtigung unrichtiger Daten (Art. 16) — Bearbeitung des Profils;</li>
    <li>auf Löschung des Kontos und der Daten (Art. 17) — „Löschung beantragen“ im Profil;</li>
    <li>auf Einschränkung der Verarbeitung, Widerspruch (Art. 18, 21) und Widerruf der Einwilligung (Art. 7 Abs. 3) — ohne Auswirkung auf die Rechtmäßigkeit der bisherigen Verarbeitung;</li>
    <li>
      auf Beschwerde bei einer Aufsichtsbehörde: {{ CONTROLLER.supervisoryAuthority }}. Sie können sich auch an die
      Aufsichtsbehörde an Ihrem Wohnort wenden.
    </li>
  </ul>
  <p>Bei sonstigen Fragen schreiben Sie an {{ CONTROLLER.email }}; wir antworten innerhalb eines Monats.</p>

  <h2>7. Sicherheit</h2>
  <p>
    Die Datenübertragung ist per HTTPS geschützt, Passwörter werden nur als Hash gespeichert, die Datenbank enthält nur
    Hashes der Anmelde-Token, und Protokolle enthalten keine Passwörter, Token oder E-Mail-Adressen. Zugriff auf fremde
    Konten hat nur der Administrator.
  </p>

  <h2>8. Cookies</h2>
  <p>
    Informationen zu Cookies und zum lokalen Browserspeicher finden Sie in der
    <router-link to="/cookie-policy" class="text-brand-500 underline">Cookie-Richtlinie</router-link>.
    <button type="button" class="text-brand-500 underline" @click="openPreferences">Cookie-Einstellungen ändern</button>.
  </p>

  <h2>9. Änderungen dieser Erklärung</h2>
  <p>
    Über wesentliche Änderungen informieren wir Sie in der App; betreffen die Änderungen eine Verarbeitung auf Grundlage
    einer Einwilligung, bitten wir Sie, Ihre Einwilligung erneut zu bestätigen.
  </p>
</template>
