<script setup lang="ts">
// Шаблон Політики cookies: перелік усього, що застосунок зберігає в браузері, за категоріями згоди.
import LegalPage from '@/components/privacy/LegalPage.vue'
import { COOKIE_POLICY_UPDATED, CONTROLLER } from '@/config/privacy'
import { CONSENT_STORAGE_KEY, useConsent } from '@/services/consent'
import { GUEST_KEY } from '@/services/mock_adapter'

const { openPreferences, record, trackers } = useConsent()

const NECESSARY = [
  { name: 'token, refreshToken, authToken', where: 'sessionStorage', purpose: 'Вхід в акаунт', term: 'До закриття вкладки' },
  { name: 'userInfo, calibratedThisSession', where: 'sessionStorage', purpose: 'Кеш профілю, стан калібрування', term: 'До закриття вкладки' },
  { name: CONSENT_STORAGE_KEY, where: 'localStorage', purpose: 'Ваше рішення щодо cookies', term: '12 місяців' },
  { name: 'theme, exerciseSoundOn, arkanoid.settings', where: 'localStorage', purpose: 'Тема, звук і налаштування ігор, які ви обрали', term: 'До очищення' },
  { name: GUEST_KEY, where: 'localStorage', purpose: 'Результати вправ у гостьовому режимі (лише у вашому браузері)', term: 'До очищення' },
  { name: 'Cookies Google (accounts.google.com)', where: 'Сторонні', purpose: 'Вхід через Google — лише після натискання кнопки', term: 'Згідно з політикою Google' },
]
</script>

<template>
  <LegalPage title="Політика cookies" :updated="COOKIE_POLICY_UPDATED">
    <p>
      Cookies і подібні технології (localStorage, sessionStorage) — це невеликі записи у вашому браузері. Необхідні
      записи використовуються без згоди, бо без них сервіс не працює. Усі інші — лише після вашої явної згоди.
    </p>
    <p>
      Поточний вибір:
      <b v-if="record"
        >аналітика — {{ record.categories.analytics ? 'дозволено' : 'вимкнено' }}, маркетинг і сторонній вміст —
        {{ record.categories.marketing ? 'дозволено' : 'вимкнено' }}</b
      >
      <b v-else>рішення ще не ухвалено (усе необов'язкове вимкнено)</b>.
      <button type="button" class="ml-1 text-brand-500 underline" @click="openPreferences">Змінити або відкликати</button>
    </p>

    <h2>Необхідні</h2>
    <table>
      <thead>
        <tr><th>Назва</th><th>Де</th><th>Призначення</th><th>Строк</th></tr>
      </thead>
      <tbody>
        <tr v-for="row in NECESSARY" :key="row.name">
          <td><code>{{ row.name }}</code></td><td>{{ row.where }}</td><td>{{ row.purpose }}</td><td>{{ row.term }}</td>
        </tr>
      </tbody>
    </table>

    <h2>Аналітичні</h2>
    <p v-if="trackers.some((t) => t.category === 'analytics')">
      Сервіс аналітики (<code>{{ trackers.find((t) => t.category === 'analytics')?.src }}</code>) — знеособлена статистика
      відвідувань. Завантажується лише після згоди; при відкликанні згоди його cookies видаляються.
    </p>
    <p v-else>Наразі не використовуються.</p>

    <h2>Маркетингові та сторонній вміст</h2>
    <p>
      Вбудовані відео YouTube відтворюються через youtube-nocookie.com і лише після вашої згоди або натискання «Показати
      відео». Рекламних трекерів застосунок не використовує<template v-if="trackers.some((t) => t.category === 'marketing')"
        >, окрім налаштованого адміністратором маркетингового скрипту, що завантажується лише за згоди</template
      >.
    </p>

    <h2>Як керувати</h2>
    <ul>
      <li>Кнопка «Налаштування cookies» у бічному меню, профілі та на цій сторінці.</li>
      <li>«Очистити дані в цьому браузері» в профілі видаляє всі записи застосунку з localStorage.</li>
      <li>Також ви можете видалити cookies у налаштуваннях браузера.</li>
    </ul>
    <p>Питання: {{ CONTROLLER.email }}.</p>
  </LegalPage>
</template>
