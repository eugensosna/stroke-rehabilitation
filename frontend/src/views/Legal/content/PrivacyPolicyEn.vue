<script setup lang="ts">
// Privacy Policy in English (GDPR Art. 13–14). Contact details and retention periods — src/config/privacy.ts.
import { CONTROLLER, RETENTION } from '@/config/privacy'
import { useConsent } from '@/services/consent'

const { openPreferences } = useConsent()
const inactiveYears = Math.round(RETENTION.inactiveUserDays / 365)
</script>

<template>
  <h2>1. Who processes your data</h2>
  <p>
    Data controller: {{ CONTROLLER.name }}, {{ CONTROLLER.address }}. Email for data protection enquiries:
    {{ CONTROLLER.email }}. {{ CONTROLLER.dpo }}.
  </p>

  <h2>2. What data we collect</h2>
  <p>We only collect what is needed to run the hand rehabilitation service:</p>
  <ul>
    <li><b>Account data:</b> email, name, password (stored only as a cryptographic hash), sign-in method (password or Google).</li>
    <li><b>Profile data (optional):</b> nickname, a short bio, avatar.</li>
    <li>
      <b>Training results (health data):</b> numerical metrics from exercises and games — number of attempts, amplitude,
      speed and duration of movements, difficulty levels, calibration ranges.
    </li>
    <li><b>Technical data:</b> registration and last sign-in dates, the date of consent and the version of this policy.</li>
  </ul>
  <p>
    <b>Camera video is neither transmitted nor stored.</b> Hand recognition runs in your browser; only the calculated
    numerical metrics are sent to the server. If the administrator enables server-side recognition, frames are processed
    in memory and are not recorded.
  </p>

  <h2>3. Purposes and legal bases of processing</h2>
  <ul>
    <li>Providing the service and maintaining your account — performance of a contract (Art. 6(1)(b) GDPR).</li>
    <li>
      Processing training results as health data — your explicit consent (Art. 9(2)(a) GDPR), which you give during
      registration.
    </li>
    <li>Service security (sign-in protection, error logs without passwords or tokens) — legitimate interest (Art. 6(1)(f)).</li>
    <li>Analytics and third-party content — only with your cookie consent (Art. 6(1)(a)).</li>
  </ul>

  <h2>4. Who we share data with</h2>
  <ul>
    <li>The hosting provider and the database provider — as data processors under contract (Art. 28 GDPR).</li>
    <li>Google — only if you choose to sign in with Google (we receive your email and name).</li>
    <li>The rehabilitation specialist who supervises your training — if this feature is enabled.</li>
  </ul>
  <p>We do not sell personal data and do not use it for advertising.</p>

  <h2>5. Retention periods</h2>
  <ul>
    <li>Account data and training results — as long as the account is active.</li>
    <li>
      After a deletion request — {{ RETENTION.deletionGraceDays }} days (so you can change your mind), after which the
      data is permanently deleted.
    </li>
    <li>
      If you have not signed in for more than {{ inactiveYears }} years, the profile is automatically anonymised: email,
      name, avatar and other identifiers are deleted.
    </li>
    <li>Expired sign-in tokens — up to {{ RETENTION.expiredTokensDays }} days after expiry.</li>
  </ul>

  <h2>6. Your rights</h2>
  <p>You have the right to:</p>
  <ul>
    <li>access your data and receive a copy in a machine-readable format (Art. 15, 20) — the “JSON” and “CSV” buttons in your profile;</li>
    <li>rectify inaccurate data (Art. 16) — by editing your profile;</li>
    <li>erase your account and data (Art. 17) — “Request deletion” in your profile;</li>
    <li>restrict or object to processing (Art. 18, 21) and withdraw consent (Art. 7(3)) — without affecting the lawfulness of prior processing;</li>
    <li>
      lodge a complaint with a supervisory authority: {{ CONTROLLER.supervisoryAuthority }}. You may also contact the
      supervisory authority at your place of residence.
    </li>
  </ul>
  <p>For any other questions, write to {{ CONTROLLER.email }}; we will reply within one month.</p>

  <h2>7. Security</h2>
  <p>
    Data in transit is protected by HTTPS, passwords are stored only as hashes, the database holds only hashes of sign-in
    tokens, and logs contain no passwords, tokens or email addresses. Only the administrator can access other users'
    accounts.
  </p>

  <h2>8. Cookies</h2>
  <p>
    Cookies and browser local storage are described in the
    <router-link to="/cookie-policy" class="text-brand-500 underline">Cookie Policy</router-link>.
    <button type="button" class="text-brand-500 underline" @click="openPreferences">Change cookie settings</button>.
  </p>

  <h2>9. Changes to this policy</h2>
  <p>
    We will notify you of significant changes in the app; if the changes concern processing based on consent, we will ask
    you to confirm your consent again.
  </p>
</template>
