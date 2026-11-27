<script setup lang="ts">
// Cookie Policy: a list of everything the app stores in the browser, by consent category.
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import LegalPage from '@/components/privacy/LegalPage.vue'
import { COOKIE_POLICY_UPDATED, CONTROLLER } from '@/config/privacy'
import { CONSENT_STORAGE_KEY, useConsent } from '@/services/consent'
import { GUEST_KEY } from '@/services/mock_adapter'

const { t } = useI18n()
const { openPreferences, record, trackers } = useConsent()

/** Table rows: record name, where it is stored, translation key of the purpose and duration */
const NECESSARY_ROWS = [
  { name: 'token, refreshToken, authToken', where: 'sessionStorage', id: 'auth' },
  { name: 'userInfo, calibratedThisSession', where: 'sessionStorage', id: 'cache' },
  { name: CONSENT_STORAGE_KEY, where: 'localStorage', id: 'consent' },
  { name: 'theme, exerciseSoundOn, arkanoid.settings, app.locale', where: 'localStorage', id: 'settings' },
  { name: GUEST_KEY, where: 'localStorage', id: 'guest' },
  { name: 'Cookies Google (accounts.google.com)', where: null, id: 'google' },
] as const

const necessary = computed(() =>
  NECESSARY_ROWS.map((r) => ({
    name: r.name,
    where: r.where ?? t('cookiePolicy.thirdParty'),
    purpose: t(`cookiePolicy.rows.${r.id}.purpose`),
    term: t(`cookiePolicy.rows.${r.id}.term`),
  })),
)

const analyticsTracker = computed(() => trackers.find((tr) => tr.category === 'analytics'))
const hasMarketing = computed(() => trackers.some((tr) => tr.category === 'marketing'))
const state = (on: boolean) => (on ? t('cookiePolicy.allowed') : t('cookiePolicy.disabled'))
</script>

<template>
  <LegalPage :title="t('legal.cookiePolicy')" :updated="COOKIE_POLICY_UPDATED">
    <p>{{ t('cookiePolicy.intro') }}</p>
    <p>
      {{ t('cookiePolicy.currentChoice') }}:
      <b v-if="record">{{
        t('cookiePolicy.choice', { analytics: state(record.categories.analytics), marketing: state(record.categories.marketing) })
      }}</b>
      <b v-else>{{ t('cookiePolicy.noDecision') }}</b>.
      <button type="button" class="ml-1 text-brand-500 underline" @click="openPreferences">{{ t('cookiePolicy.change') }}</button>
    </p>

    <h2>{{ t('privacy.categories.necessary.title') }}</h2>
    <table>
      <thead>
        <tr>
          <th>{{ t('cookiePolicy.table.name') }}</th>
          <th>{{ t('cookiePolicy.table.where') }}</th>
          <th>{{ t('cookiePolicy.table.purpose') }}</th>
          <th>{{ t('cookiePolicy.table.term') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in necessary" :key="row.name">
          <td><code>{{ row.name }}</code></td><td>{{ row.where }}</td><td>{{ row.purpose }}</td><td>{{ row.term }}</td>
        </tr>
      </tbody>
    </table>

    <h2>{{ t('privacy.categories.analytics.title') }}</h2>
    <i18n-t v-if="analyticsTracker" keypath="cookiePolicy.analytics" tag="p" scope="global">
      <template #src><code>{{ analyticsTracker.src }}</code></template>
    </i18n-t>
    <p v-else>{{ t('cookiePolicy.notUsed') }}</p>

    <h2>{{ t('privacy.categories.marketing.title') }}</h2>
    <p>{{ t('cookiePolicy.marketing') }}{{ hasMarketing ? t('cookiePolicy.marketingConfigured') : '' }}.</p>

    <h2>{{ t('cookiePolicy.manageTitle') }}</h2>
    <ul>
      <li>{{ t('cookiePolicy.manage1') }}</li>
      <li>{{ t('cookiePolicy.manage2') }}</li>
      <li>{{ t('cookiePolicy.manage3') }}</li>
    </ul>
    <p>{{ t('cookiePolicy.questions', { email: CONTROLLER.email }) }}</p>
  </LegalPage>
</template>
