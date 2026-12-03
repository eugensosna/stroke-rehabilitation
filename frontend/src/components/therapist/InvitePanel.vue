<script setup lang="ts">
// Invitation of a patient: a temporary single-use code and a link with it
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { localeTag } from '@/i18n'
import { useToast } from '@/composables/useToast'
import { apiErrorMessage } from '@/services/profile_service'
import { TherapistService } from '@/services/therapist_service'
import type { Invitation } from '@/types/therapist'

const { t } = useI18n()
const router = useRouter()
const toast = useToast()
const invitation = ref<Invitation | null>(null)
const busy = ref(false)

const link = computed(() =>
  invitation.value ? window.location.origin + router.resolve(`/invite/${invitation.value.code}`).href : '',
)
const expires = computed(() =>
  invitation.value
    ? new Date(invitation.value.expiresAt).toLocaleString(localeTag(), { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
    : '',
)

async function create() {
  busy.value = true
  try {
    invitation.value = await TherapistService.invite()
  } catch (e) {
    toast.error(apiErrorMessage(e, t('therapist.invite.createError')))
  } finally {
    busy.value = false
  }
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(t('therapist.invite.copied'))
  } catch {
    // no clipboard access (http or a denied permission) — the text can be selected by hand
    toast.info(t('therapist.invite.copyByHand'))
  }
}

const button =
  'h-11 rounded-lg border border-gray-300 px-4 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-white/5'
</script>

<template>
  <section class="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]" data-testid="invite">
    <div class="flex flex-wrap items-center gap-4">
      <p class="min-w-0 flex-1 text-sm text-gray-600 dark:text-gray-400">{{ t('therapist.invite.help') }}</p>
      <button type="button" :disabled="busy" class="h-11 rounded-lg bg-brand-500 px-4 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-60" @click="create">
        {{ t('therapist.invite.create') }}
      </button>
    </div>
    <dl v-if="invitation" class="mt-4 space-y-3 text-sm text-gray-700 dark:text-gray-300">
      <div class="flex flex-wrap items-center gap-3">
        <dt class="w-24">{{ t('therapist.invite.code') }}</dt>
        <dd class="font-mono text-2xl font-semibold tracking-widest text-gray-900 dark:text-white" data-testid="invite-code">{{ invitation.code }}</dd>
        <dd><button type="button" :class="button" @click="copy(invitation.code)">{{ t('therapist.invite.copy') }}</button></dd>
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <dt class="w-24">{{ t('therapist.invite.link') }}</dt>
        <dd class="min-w-0 break-all" data-testid="invite-link">{{ link }}</dd>
        <dd><button type="button" :class="button" @click="copy(link)">{{ t('therapist.invite.copy') }}</button></dd>
      </div>
      <div class="text-gray-500 dark:text-gray-400">{{ t('therapist.invite.valid', { date: expires }) }}</div>
    </dl>
  </section>
</template>
