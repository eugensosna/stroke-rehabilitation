<script setup lang="ts">
// "My data and privacy": data subject rights (GDPR Art. 15–21) — export, account deletion,
// consent status, cookie settings, clearing this browser's data.
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { PrivacyService } from '@/services/privacy_service'
import { apiErrorMessage } from '@/services/profile_service'
import { useConsent } from '@/services/consent'
import { usePrivacyStatus } from '@/composables/usePrivacyStatus'
import { useToast } from '@/composables/useToast'
import { AuthStore } from '@/store/auth_store'
import { formatDate } from '@/utils/profileFormat'
import type { ExportFormat } from '@/types/privacy'
import type { UserProfile } from '@/types/profile'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const props = defineProps<{ profile: UserProfile | null }>()

const router = useRouter()
const toast = useToast()
const { openPreferences } = useConsent()

const { status, load: loadStatus, acceptPolicy: saveConsent } = usePrivacyStatus()
const loadError = ref<string | null>(null)
const exporting = ref<ExportFormat | null>(null)
const busy = ref(false)

// deletion dialog
const dialogOpen = ref(false)
const password = ref('')
const confirmed = ref(false)
const dialogError = ref<string | null>(null)
const needsPassword = computed(() => props.profile?.authProvider !== 'GOOGLE')

async function load() {
  loadError.value = null
  try {
    await loadStatus()
  } catch (error) {
    loadError.value = apiErrorMessage(error, t('privacy.card.errors.load'))
  }
}
onMounted(load)

async function exportData(format: ExportFormat) {
  exporting.value = format
  try {
    await PrivacyService.exportData(format)
    toast.success(t('privacy.card.toast.exported'))
  } catch (error) {
    toast.error(apiErrorMessage(error, t('privacy.card.errors.export')))
  } finally {
    exporting.value = null
  }
}

async function acceptPolicy() {
  busy.value = true
  try {
    await saveConsent()
    toast.success(t('privacy.card.toast.consentSaved'))
  } catch (error) {
    toast.error(apiErrorMessage(error, t('privacy.card.errors.consent')))
  } finally {
    busy.value = false
  }
}

function openDialog() {
  password.value = ''
  confirmed.value = false
  dialogError.value = null
  dialogOpen.value = true
}

async function requestDeletion() {
  if (!confirmed.value || (needsPassword.value && !password.value)) {
    dialogError.value = needsPassword.value ? t('privacy.card.errors.passwordAndConfirm') : t('privacy.card.errors.confirm')
    return
  }
  busy.value = true
  dialogError.value = null
  try {
    const next = await PrivacyService.requestDeletion(needsPassword.value ? password.value : null)
    dialogOpen.value = false
    if (next === null) {
      AuthStore().logout()
      toast.success(t('privacy.card.toast.deleted'))
      await router.push('/')
      return
    }
    status.value = next
    toast.info(t('privacy.card.toast.scheduled', { date: formatDate(next.deletionScheduledAt) }))
  } catch (error) {
    dialogError.value = apiErrorMessage(error, t('privacy.card.errors.request'))
  } finally {
    password.value = ''
    busy.value = false
  }
}

async function cancelDeletion() {
  busy.value = true
  try {
    status.value = await PrivacyService.cancelDeletion()
    toast.success(t('privacy.card.toast.cancelled'))
  } catch (error) {
    toast.error(apiErrorMessage(error, t('privacy.card.errors.cancel')))
  } finally {
    busy.value = false
  }
}

function clearLocal() {
  if (!window.confirm(t('privacy.card.clearConfirm'))) return
  PrivacyService.clearLocalData()
  toast.success(t('privacy.card.toast.localCleared'))
}

const btn =
  'inline-flex items-center justify-center rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-white/5'
</script>

<template>
  <section
    class="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6 dark:border-gray-800 dark:bg-white/[0.03]"
    aria-labelledby="privacy-card-title"
    data-testid="privacy-card"
  >
    <h3 id="privacy-card-title" class="text-lg font-semibold text-gray-800 dark:text-white/90">{{ t('privacy.card.title') }}</h3>

    <p v-if="loadError" class="mt-2 text-sm text-error-600 dark:text-error-500" role="alert">
      {{ loadError }} <button type="button" class="underline" @click="load">{{ t('common.tryAgain') }}</button>
    </p>

    <!-- pending deletion request -->
    <div
      v-if="status?.deletionRequestedAt"
      class="mt-4 rounded-xl border border-error-200 bg-error-50 p-4 text-sm text-error-700 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-400"
      role="status"
    >
      <p class="font-medium">{{ t('privacy.card.scheduledTitle', { date: formatDate(status.deletionScheduledAt) }) }}</p>
      <p class="mt-1">{{ t('privacy.card.scheduledText') }}</p>
      <button type="button" :class="[btn, 'mt-3']" :disabled="busy" @click="cancelDeletion">{{ t('privacy.card.cancelDeletion') }}</button>
    </div>

    <!-- consent to the policy -->
    <div class="mt-4 text-sm text-gray-600 dark:text-gray-400">
      <template v-if="status?.privacyAcceptedAt">
        <i18n-t keypath="privacy.card.consentGiven" scope="global">
          <template #link>
            <router-link to="/privacy-policy" class="text-brand-500 underline">{{ t('privacy.card.policyLink') }}</router-link>
          </template>
          <template #version>{{ status.privacyPolicyVersion }}</template>
          <template #date>{{ formatDate(status.privacyAcceptedAt) }}</template>
        </i18n-t>
      </template>
      <template v-else-if="status">
        <i18n-t keypath="privacy.card.consentMissing" scope="global">
          <template #link>
            <router-link to="/privacy-policy" class="text-brand-500 underline">{{ t('privacy.card.policyLink') }}</router-link>
          </template>
        </i18n-t>
      </template>
      <div v-if="status && !status.consentUpToDate" class="mt-2">
        <p v-if="status.privacyAcceptedAt">{{ t('privacy.card.policyUpdated', { v: status.currentPolicyVersion }) }}</p>
        <button type="button" :class="[btn, 'mt-2']" :disabled="busy" @click="acceptPolicy">{{ t('privacy.card.acceptCurrent') }}</button>
      </div>
    </div>

    <!-- export -->
    <div class="mt-5">
      <h4 class="text-sm font-medium text-gray-800 dark:text-white/90">{{ t('privacy.card.exportTitle') }}</h4>
      <p class="mt-1 text-sm text-gray-500 dark:text-gray-400">
        {{ t('privacy.card.exportText') }}
      </p>
      <div class="mt-2 flex flex-wrap gap-2">
        <button type="button" :class="btn" :disabled="exporting !== null" data-testid="export-json" @click="exportData('json')">
          {{ exporting === 'json' ? t('privacy.card.preparing') : 'JSON' }}
        </button>
        <button type="button" :class="btn" :disabled="exporting !== null" data-testid="export-csv" @click="exportData('csv')">
          {{ exporting === 'csv' ? t('privacy.card.preparing') : 'CSV (ZIP)' }}
        </button>
      </div>
    </div>

    <!-- cookies and local data -->
    <div class="mt-5">
      <h4 class="text-sm font-medium text-gray-800 dark:text-white/90">{{ t('privacy.card.cookiesTitle') }}</h4>
      <div class="mt-2 flex flex-wrap gap-2">
        <button type="button" :class="btn" @click="openPreferences">{{ t('legal.cookieSettings') }}</button>
        <button type="button" :class="btn" @click="clearLocal">{{ t('privacy.card.clearLocal') }}</button>
      </div>
    </div>

    <!-- deletion -->
    <div v-if="!status?.deletionRequestedAt" class="mt-5 border-t border-gray-200 pt-5 dark:border-gray-800">
      <h4 class="text-sm font-medium text-gray-800 dark:text-white/90">{{ t('privacy.card.deleteTitle') }}</h4>
      <p class="mt-1 text-sm text-gray-500 dark:text-gray-400">
        {{ t('privacy.card.deleteText') }}
        <template v-if="status && status.deletionGraceDays > 0">
          {{ t('privacy.card.deleteGrace', { days: t('units.days', status.deletionGraceDays) }) }}
        </template>
      </p>
      <button
        type="button"
        class="mt-2 inline-flex items-center justify-center rounded-lg border border-error-300 px-3 py-2 text-sm font-medium text-error-600 hover:bg-error-50 dark:border-error-500/40 dark:text-error-500 dark:hover:bg-error-500/10"
        data-testid="request-deletion"
        @click="openDialog"
      >
        {{ t('privacy.card.requestDeletion') }}
      </button>
    </div>

    <p v-if="status && status.inactiveUserDays > 0" class="mt-4 text-xs text-gray-400">
      {{
        status.inactiveAction === 'DELETE'
          ? t('privacy.card.inactiveDelete', { months: Math.round(status.inactiveUserDays / 30) })
          : t('privacy.card.inactiveAnonymize', { months: Math.round(status.inactiveUserDays / 30) })
      }}
    </p>

    <!-- confirmation dialog -->
    <Teleport to="body">
    <div
      v-if="dialogOpen"
      class="fixed inset-0 z-[100000] flex items-end justify-center bg-gray-900/50 sm:items-center sm:p-4"
      @click.self="dialogOpen = false"
      @keydown.esc="dialogOpen = false"
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-title"
        class="w-full max-w-md rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl sm:p-6 dark:bg-gray-900"
        @submit.prevent="requestDeletion"
      >
        <h2 id="delete-title" class="text-lg font-semibold text-gray-800 dark:text-white/90">{{ t('privacy.card.dialogTitle') }}</h2>
        <p class="mt-2 text-sm text-gray-600 dark:text-gray-400">
          {{
            status && status.deletionGraceDays > 0
              ? t('privacy.card.dialogTextGrace', { days: t('units.days', status.deletionGraceDays) })
              : t('privacy.card.dialogText')
          }}
        </p>
        <label v-if="needsPassword" class="mt-4 block text-sm font-medium text-gray-700 dark:text-gray-400" for="delete-password">
          {{ t('privacy.card.currentPassword') }}
          <input
            id="delete-password"
            v-model="password"
            type="password"
            autocomplete="current-password"
            class="mt-1.5 h-11 w-full rounded-lg border border-gray-300 bg-transparent px-4 text-sm text-gray-800 dark:border-gray-700 dark:text-white/90"
          />
        </label>
        <label class="mt-4 flex items-start gap-3 text-sm text-gray-600 dark:text-gray-400">
          <input v-model="confirmed" type="checkbox" class="mt-0.5 h-5 w-5 shrink-0 accent-error-500" />
          {{ t('privacy.card.understand') }}
        </label>
        <p v-if="dialogError" class="mt-3 text-sm text-error-600 dark:text-error-500" role="alert">{{ dialogError }}</p>
        <div class="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" :class="btn" @click="dialogOpen = false">{{ t('common.cancel') }}</button>
          <button
            type="submit"
            :disabled="busy"
            class="rounded-lg bg-error-500 px-4 py-2 text-sm font-medium text-white hover:bg-error-600 disabled:opacity-60"
          >
            {{ t('privacy.card.deleteTitle') }}
          </button>
        </div>
      </form>
    </div>
    </Teleport>
  </section>
</template>
