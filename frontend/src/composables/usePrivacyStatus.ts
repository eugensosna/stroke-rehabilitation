// Consent status of the signed-in user, shared by the reminder and the privacy card in the profile
import { computed, ref } from 'vue'
import { PrivacyService } from '@/services/privacy_service'
import { currentEmail } from '@/utils/role'
import type { PrivacyStatus } from '@/types/privacy'

const status = ref<PrivacyStatus | null>(null)
/** Whose status is loaded: another user may sign in without a page reload */
const owner = ref<string | null>(null)

async function load(): Promise<void> {
  const email = currentEmail()
  if (owner.value !== email) status.value = null
  owner.value = email
  if (!email) return
  const loaded = await PrivacyService.getStatus()
  if (owner.value === email) status.value = loaded
}

/** Once per user: the layout is mounted again on every page */
async function ensureLoaded(): Promise<void> {
  if (!status.value || owner.value !== currentEmail()) await load()
}

async function acceptPolicy(): Promise<void> {
  status.value = await PrivacyService.acceptPolicy()
}

/** The user has never given consent, e.g. the account was created by an administrator */
const consentMissing = computed(() => status.value !== null && !status.value.privacyAcceptedAt)

export const usePrivacyStatus = () => ({ status, consentMissing, load, ensureLoaded, acceptPolicy })
