<script setup lang="ts">
// Donation receipt: a user with a Russian-language browser attaches it, an administrator checks it and
// the games then run without the Warship page
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { apiErrorMessage } from '@/services/profile_service'
import { PROOF_MAX_BYTES, PROOF_TYPES, WarshipService } from '@/services/warship_service'
import { useToast } from '@/composables/useToast'
import { formatDate } from '@/utils/profileFormat'
import { browserHasRussian } from '@/utils/warship'
import type { WarshipStatus } from '@/types/warship'

const { t } = useI18n()
const toast = useToast()
const status = ref<WarshipStatus | null>(null)
const loadError = ref<string | null>(null)
const file = ref<File | null>(null)
const comment = ref('')
const error = ref<string | null>(null)
const busy = ref(false)
/** Show the form even though a receipt is waiting for review */
const replacing = ref(false)

/** Only when the server has the page switched on, and only for those who see it or dealt with a receipt already */
const visible = computed(
  () =>
    status.value?.enabled !== false &&
    (browserHasRussian() || !!status.value?.proof || !!status.value?.exempt),
)
const proof = computed(() => status.value?.proof ?? null)
const showForm = computed(
  () => !!status.value && !status.value.exempt && (proof.value?.status !== 'PENDING' || replacing.value),
)

async function load() {
  loadError.value = null
  try {
    status.value = await WarshipService.status()
  } catch (e) {
    loadError.value = apiErrorMessage(e, t('donation.loadError'))
  }
}
onMounted(load)

function pick(e: Event) {
  const chosen = (e.target as HTMLInputElement).files?.[0] ?? null
  error.value = null
  if (chosen && !PROOF_TYPES.includes(chosen.type)) error.value = t('donation.fileType')
  else if (chosen && chosen.size > PROOF_MAX_BYTES) error.value = t('donation.fileSize')
  file.value = error.value ? null : chosen
}

function readAsDataUrl(f: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(f)
  })
}

async function submit() {
  if (!file.value || !status.value) return
  busy.value = true
  error.value = null
  try {
    const dataUrl = await readAsDataUrl(file.value)
    status.value.proof = await WarshipService.submitProof({
      fileName: file.value.name,
      dataUrl,
      comment: comment.value.trim() || undefined,
    })
    file.value = null
    comment.value = ''
    replacing.value = false
    toast.success(t('donation.sent'))
  } catch (e) {
    error.value = apiErrorMessage(e, t('donation.error'))
  } finally {
    busy.value = false
  }
}

const btn =
  'inline-flex items-center justify-center rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-white/5'
const input =
  'mt-1.5 w-full rounded-lg border border-gray-300 bg-transparent px-4 py-2.5 text-sm text-gray-800 dark:border-gray-700 dark:text-white/90'
const label = 'block text-sm font-medium text-gray-700 dark:text-gray-400'
</script>

<template>
  <section
    v-if="loadError || (status && visible)"
    id="donation"
    class="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6 dark:border-gray-800 dark:bg-white/[0.03]"
    aria-labelledby="donation-card-title"
    data-testid="donation-card"
  >
    <h3 id="donation-card-title" class="text-lg font-semibold text-gray-800 dark:text-white/90">{{ t('donation.title') }}</h3>

    <p v-if="loadError" class="mt-2 text-sm text-error-600 dark:text-error-500" role="alert">
      {{ loadError }}
      <button type="button" class="ml-1 underline" @click="load">{{ t('common.tryAgain') }}</button>
    </p>

    <template v-else-if="status">
      <p v-if="status.exempt" class="mt-2 text-sm text-success-700 dark:text-success-500">{{ t('donation.approved') }}</p>

      <template v-else>
        <p class="mt-1 text-sm text-gray-500 dark:text-gray-400">
          {{ t('donation.intro') }}
          <router-link to="/warship" class="font-medium text-brand-600 underline underline-offset-2 dark:text-brand-400">{{ t('donation.donateLink') }}</router-link>
        </p>

        <p v-if="proof?.status === 'PENDING'" class="mt-3 text-sm text-gray-700 dark:text-gray-300" data-testid="donation-pending">
          {{ t('donation.pending', { file: proof.fileName, date: formatDate(proof.submittedAt) }) }}
        </p>
        <p v-else-if="proof?.status === 'REJECTED'" class="mt-3 text-sm text-error-600 dark:text-error-500">{{ t('donation.rejected') }}</p>

        <button v-if="proof?.status === 'PENDING' && !replacing" type="button" :class="[btn, 'mt-3']" @click="replacing = true">
          {{ t('donation.replace') }}
        </button>

        <form v-if="showForm" class="mt-4 space-y-4" @submit.prevent="submit">
          <label :class="label">
            {{ t('donation.file') }}
            <input
              type="file"
              name="receipt"
              required
              :accept="PROOF_TYPES.join(',')"
              :class="[input, 'file:mr-3 file:rounded file:border-0 file:bg-gray-100 file:px-3 file:py-1 dark:file:bg-white/10 dark:file:text-gray-300']"
              @change="pick"
            />
          </label>
          <label :class="label">
            {{ t('donation.comment') }}
            <textarea v-model="comment" name="comment" rows="2" maxlength="500" :placeholder="t('donation.commentPlaceholder')" :class="input" />
          </label>
          <p v-if="error" class="text-sm text-error-600 dark:text-error-500" role="alert">{{ error }}</p>
          <div class="flex gap-2">
            <button type="submit" :disabled="busy || !file" class="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-60">
              {{ t('donation.submit') }}
            </button>
            <button v-if="replacing" type="button" :class="btn" @click="replacing = false">{{ t('common.cancel') }}</button>
          </div>
        </form>
      </template>
    </template>
  </section>
</template>
