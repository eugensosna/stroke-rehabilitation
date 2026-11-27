<script setup lang="ts">
// Privacy Policy (GDPR Art. 13–14): text in the UI language. Details and periods — src/config/privacy.ts.
import { computed, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import LegalPage from '@/components/privacy/LegalPage.vue'
import { PRIVACY_POLICY_UPDATED, PRIVACY_POLICY_VERSION } from '@/config/privacy'
import type { AppLocale } from '@/i18n'
import PrivacyPolicyUk from './content/PrivacyPolicyUk.vue'
import PrivacyPolicyEn from './content/PrivacyPolicyEn.vue'
import PrivacyPolicyDe from './content/PrivacyPolicyDe.vue'

const CONTENT: Record<AppLocale, Component> = { de: PrivacyPolicyDe, en: PrivacyPolicyEn, uk: PrivacyPolicyUk }

const { t, locale } = useI18n()
const content = computed(() => CONTENT[locale.value as AppLocale] ?? PrivacyPolicyDe)
</script>

<template>
  <LegalPage :title="t('legal.privacyPolicy')" :updated="PRIVACY_POLICY_UPDATED" :version="PRIVACY_POLICY_VERSION">
    <component :is="content" />
  </LegalPage>
</template>
