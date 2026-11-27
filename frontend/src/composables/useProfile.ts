// Profile page state: loading the profile and statistics, switching the period, saving changes.
import { ref, watch } from 'vue'
import { apiErrorMessage, ProfileService } from '@/services/profile_service'
import { browserTimezone } from '@/utils/profileFormat'
import { useToast } from './useToast'
import { userStore } from '@/store/userInfo_store'
import type { ProfileUpdate, StatsPeriod, UserProfile, UserStats } from '@/types/profile'
import { t } from '@/i18n'

const USER_INFO_KEY = 'userInfo'

export function useProfile() {
  const toast = useToast()
  const timezone = browserTimezone()

  const profile = ref<UserProfile | null>(null)
  const profileLoading = ref(false)
  const profileError = ref<string | null>(null)

  const period = ref<StatsPeriod>('30d')
  const stats = ref<UserStats | null>(null)
  const statsLoading = ref(false)
  const statsError = ref<string | null>(null)

  const saving = ref(false)

  async function loadProfile() {
    profileLoading.value = true
    profileError.value = null
    try {
      profile.value = await ProfileService.getProfile()
      userStore().setAvatar(profile.value.avatar)
    } catch (e) {
      profileError.value = apiErrorMessage(e, t('profile.errors.load'))
    } finally {
      profileLoading.value = false
    }
  }

  // a reply to an outdated request (the period has changed) is discarded
  let statsRequest = 0
  async function loadStats() {
    const id = ++statsRequest
    statsLoading.value = true
    statsError.value = null
    try {
      const result = await ProfileService.getStats(period.value, timezone)
      if (id === statsRequest) stats.value = result
    } catch (e) {
      if (id === statsRequest) statsError.value = apiErrorMessage(e, t('profile.errors.loadStats'))
    } finally {
      if (id === statsRequest) statsLoading.value = false
    }
  }

  /** @returns true if saved */
  async function save(update: ProfileUpdate): Promise<boolean> {
    if (Object.keys(update).length === 0) {
      toast.info(t('profile.toast.noChanges'))
      return true
    }
    saving.value = true
    try {
      profile.value = await ProfileService.updateProfile(update)
      syncUserMenu(profile.value)
      userStore().setAvatar(profile.value.avatar)
      toast.success(t('profile.toast.saved'))
      return true
    } catch (e) {
      toast.error(apiErrorMessage(e, t('profile.errors.save')))
      return false
    } finally {
      saving.value = false
    }
  }

  watch(period, loadStats)

  return { profile, profileLoading, profileError, period, stats, statsLoading, statsError, saving, loadProfile, loadStats, save }
}

/** The updated name is visible in the user menu right after a page reload */
function syncUserMenu(p: UserProfile) {
  try {
    const raw = sessionStorage.getItem(USER_INFO_KEY)
    if (!raw) return
    sessionStorage.setItem(USER_INFO_KEY, JSON.stringify({ ...JSON.parse(raw), name: p.name, fullName: p.fullName }))
  } catch {
    // storage unavailable — the menu will update after the next sign-in
  }
}
