<script setup lang="ts">
// Політика конфіденційності (GDPR ст. 13–14): текст мовою інтерфейсу. Реквізити й строки — src/config/privacy.ts.
import { computed, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import LegalPage from '@/components/privacy/LegalPage.vue'
import { PRIVACY_POLICY_UPDATED, PRIVACY_POLICY_VERSION } from '@/config/privacy'
import type { AppLocale } from '@/i18n'
import PrivacyPolicyUk from './content/PrivacyPolicyUk.vue'
import PrivacyPolicyEn from './content/PrivacyPolicyEn.vue'
import PrivacyPolicyDe from './content/PrivacyPolicyDe.vue'

const CONTENT: Record<AppLocale, Component> = { uk: PrivacyPolicyUk, en: PrivacyPolicyEn, de: PrivacyPolicyDe }

const { t, locale } = useI18n()
const content = computed(() => CONTENT[locale.value as AppLocale] ?? PrivacyPolicyUk)
</script>

<template>
  <LegalPage :title="t('legal.privacyPolicy')" :updated="PRIVACY_POLICY_UPDATED" :version="PRIVACY_POLICY_VERSION">
    <component :is="content" />
  </LegalPage>
</template>
