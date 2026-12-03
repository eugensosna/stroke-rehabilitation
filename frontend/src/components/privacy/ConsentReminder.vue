<script setup lang="ts">
// Reminder for a signed-in user without consent to data processing (the account was created by an administrator).
// It stays on the pages until consent is given; until then the server does not store training results.
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import ConsentCheckbox from './ConsentCheckbox.vue'
import { usePrivacyStatus } from '@/composables/usePrivacyStatus'
import { useToast } from '@/composables/useToast'
import { apiErrorMessage } from '@/services/profile_service'

/** inline — shown next to a result that could not be saved, also on the exercise pages */
const props = defineProps<{ inline?: boolean }>()
const emit = defineEmits<{ accepted: [] }>()

const { t } = useI18n()
const toast = useToast()
const route = useRoute()
const { consentMissing, ensureLoaded, acceptPolicy } = usePrivacyStatus()

// nothing may move the picture while the patient is working in front of the camera
const visible = computed(() => consentMissing.value && (props.inline || (route.name !== 'Exercise' && route.name !== 'Calibration')))

const agreed = ref(false)
const busy = ref(false)
const error = ref<string | null>(null)

// if the status is unavailable, the page works without the reminder; it is requested again on the next page
onMounted(() => ensureLoaded().catch(() => {}))

async function accept() {
  busy.value = true
  error.value = null
  try {
    await acceptPolicy()
    toast.success(t('privacy.card.toast.consentSaved'))
    emit('accepted')
  } catch (e) {
    error.value = apiErrorMessage(e, t('privacy.card.errors.consent'))
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section
    v-if="visible"
    class="mb-5 rounded-2xl border border-warning-300 bg-warning-50 p-5 print:hidden dark:border-warning-500/40 dark:bg-warning-500/10"
    aria-labelledby="consent-reminder-title"
    data-testid="consent-reminder"
  >
    <h2 id="consent-reminder-title" class="text-lg font-semibold text-gray-800 dark:text-white/90">{{ t('privacy.reminder.title') }}</h2>
    <p class="mt-1 text-sm text-gray-700 dark:text-gray-300">{{ t('privacy.reminder.text') }}</p>
    <form class="mt-4 space-y-4" @submit.prevent="accept">
      <ConsentCheckbox v-model="agreed" health-data :error="error" />
      <button
        type="submit"
        :disabled="!agreed || busy"
        class="h-11 rounded-lg bg-brand-500 px-4 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-60"
      >
        {{ t('privacy.reminder.accept') }}
      </button>
    </form>
  </section>
</template>
