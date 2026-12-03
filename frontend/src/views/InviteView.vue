<script setup lang="ts">
// Invitation link from a specialist: the patient sees who invites and decides whether to grant access
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import AdminLayout from '@/components/layout/AdminLayout.vue'
import EmptyState from '@/components/user-profile/EmptyState.vue'
import BigButton from '@/components/exercise/BigButton.vue'
import { useToast } from '@/composables/useToast'
import { apiErrorMessage } from '@/services/profile_service'
import { MyTherapistsService } from '@/services/therapist_service'
import type { InvitationInfo } from '@/types/therapist'

const props = defineProps<{ code: string }>()
const { t } = useI18n()
const router = useRouter()
const toast = useToast()
const info = ref<InvitationInfo | null>(null)
const error = ref<string | null>(null)
const busy = ref(false)

onMounted(async () => {
  try {
    info.value = await MyTherapistsService.invitation(props.code)
  } catch (e) {
    error.value = apiErrorMessage(e, t('therapist.invite.loadError'))
  }
})

async function accept() {
  busy.value = true
  try {
    const added = await MyTherapistsService.accept(props.code)
    toast.success(t('therapist.access.granted', { name: added.fullName }))
    await router.replace('/profile')
  } catch (e) {
    error.value = apiErrorMessage(e, t('therapist.access.error'))
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AdminLayout>
    <EmptyState v-if="error" icon="⚠️" :title="t('therapist.invite.title')" :text="error" :action-text="t('exercise.toList')" action-to="/exercises" />
    <p v-else-if="!info" class="text-xl text-gray-800 dark:text-gray-200">{{ t('common.loading') }}</p>
    <div v-else class="max-w-3xl space-y-6 text-gray-900 dark:text-white" data-testid="invitation">
      <h1 class="text-3xl font-bold">{{ t('therapist.invite.question', { name: info.specialistName }) }}</h1>
      <p class="text-xl leading-relaxed">{{ t('therapist.access.text') }}</p>
      <div class="flex flex-wrap gap-3">
        <BigButton :disabled="busy" @click="accept">{{ t('therapist.access.grant') }}</BigButton>
        <BigButton variant="secondary" @click="router.push('/exercises')">{{ t('therapist.invite.decline') }}</BigButton>
      </div>
    </div>
  </AdminLayout>
</template>
