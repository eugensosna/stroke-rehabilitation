<script setup lang="ts">
// "My specialist": the patient grants a rehabilitation specialist access to the training results and revokes it
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useToast } from '@/composables/useToast'
import { apiErrorMessage } from '@/services/profile_service'
import { MyTherapistsService } from '@/services/therapist_service'
import { formatDate } from '@/utils/profileFormat'
import type { TherapistInfo } from '@/types/therapist'

const { t } = useI18n()
const toast = useToast()
const therapists = ref<TherapistInfo[]>([])
/** Invitation code or email of the specialist */
const query = ref('')
const error = ref<string | null>(null)
const busy = ref(false)

async function run(action: () => Promise<void>, fallback: string) {
  busy.value = true
  error.value = null
  try {
    await action()
    therapists.value = await MyTherapistsService.list()
  } catch (e) {
    error.value = apiErrorMessage(e, t(fallback))
  } finally {
    busy.value = false
  }
}
onMounted(() => run(async () => {}, 'therapist.access.loadError'))

const grant = () =>
  run(async () => {
    const value = query.value.trim()
    let added: TherapistInfo
    if (value.includes('@')) {
      added = await MyTherapistsService.grant(value)
    } else {
      // the patient must see to whom the access is granted
      const { specialistName } = await MyTherapistsService.invitation(value)
      if (!window.confirm(t('therapist.access.confirmGrant', { name: specialistName }))) return
      added = await MyTherapistsService.accept(value)
    }
    query.value = ''
    toast.success(t('therapist.access.granted', { name: added.fullName }))
  }, 'therapist.access.error')

function revoke(th: TherapistInfo) {
  if (!window.confirm(t('therapist.access.confirmRevoke', { name: th.fullName }))) return
  void run(() => MyTherapistsService.revoke(th.id), 'therapist.access.error')
}
</script>

<template>
  <section class="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6 dark:border-gray-800 dark:bg-white/[0.03]" data-testid="therapist-access">
    <h3 class="text-lg font-semibold text-gray-800 dark:text-white/90">{{ t('therapist.access.title') }}</h3>
    <p class="mt-1 text-sm text-gray-500 dark:text-gray-400">{{ t('therapist.access.text') }}</p>
    <ul v-if="therapists.length" class="mt-4 space-y-3">
      <li v-for="th in therapists" :key="th.id" class="flex items-center justify-between gap-3 text-sm text-gray-700 dark:text-gray-300">
        <span class="min-w-0">
          <span class="font-medium">{{ th.fullName }}</span>
          <span class="block truncate text-xs text-gray-500 dark:text-gray-400">{{ th.email }} · {{ t('therapist.access.since', { date: formatDate(th.assignedAt) }) }}</span>
        </span>
        <button type="button" :disabled="busy" class="shrink-0 text-error-600 underline disabled:opacity-60 dark:text-error-500" @click="revoke(th)">
          {{ t('therapist.access.revoke') }}
        </button>
      </li>
    </ul>
    <form class="mt-4 flex flex-wrap gap-2" @submit.prevent="grant">
      <input
        v-model="query"
        type="text"
        autocomplete="off"
        required
        maxlength="255"
        :placeholder="t('therapist.access.codeOrEmail')"
        :aria-label="t('therapist.access.codeOrEmail')"
        class="h-11 min-w-0 flex-1 rounded-lg border border-gray-300 bg-transparent px-4 text-sm text-gray-800 dark:border-gray-700 dark:text-white/90"
      />
      <button type="submit" :disabled="busy" class="h-11 rounded-lg bg-brand-500 px-4 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-60">
        {{ t('therapist.access.grant') }}
      </button>
    </form>
    <p v-if="error" class="mt-2 text-sm text-error-600 dark:text-error-500" role="alert">{{ error }}</p>
  </section>
</template>
