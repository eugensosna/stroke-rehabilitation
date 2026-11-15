import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { AuthStore } from './auth_store'
import type { userInfo } from '@/types/user'
import { UserDetailService } from '@/services/user_service'
import { ProfileService } from '@/services/profile_service'

export const userStore = defineStore('user', () => {
  const storageUserInfoKey: string = 'userInfo'
  const savedUserInfo = ref<userInfo | null>(null)
  const getUserInfo = computed(async () => {
    let result: userInfo | null = null
    if (!savedUserInfo.value) {
      let userInfoFromStorage: userInfo | null = null
      const rawUserInfoFromStorage = sessionStorage.getItem(storageUserInfoKey)
      if (rawUserInfoFromStorage) {
        try {
          userInfoFromStorage = JSON.parse(rawUserInfoFromStorage)
        } catch (e) {
          console.error(
            'erro parse data from key {} data {}, error {}',
            storageUserInfoKey,
            rawUserInfoFromStorage,
            e,
          )
        }
      }
      if (userInfoFromStorage) {
        savedUserInfo.value = userInfoFromStorage
      }
    }
    if (!savedUserInfo.value) {
      if (AuthStore().isAuthenticated) {
        try {
          const response = await UserDetailService.profile()
          if (response) {
            savedUserInfo.value = response
            sessionStorage.setItem(storageUserInfoKey, JSON.stringify(response))
          }
        } catch (error) {
          console.error('error fetch current user info  from remote', error)
        }
      }
    }
    if (savedUserInfo.value) {
      result = savedUserInfo.value
    }

    return result
  })
  // Аватар для меню користувача: "preset:<id>", data URL або null (дані з /user/profile)
  const avatar = ref<string | null>(null)
  const avatarLoaded = ref(false)

  function setAvatar(value: string | null) {
    avatar.value = value
    avatarLoaded.value = true
  }

  async function loadAvatar() {
    if (avatarLoaded.value || !AuthStore().isAuthenticated) return
    try {
      setAvatar((await ProfileService.getProfile()).avatar ?? null)
    } catch (e) {
      console.error('error fetch current user avatar', e)
    }
  }

  function resetAvatar() {
    avatar.value = null
    avatarLoaded.value = false
  }

  return { getUserInfo, avatar, setAvatar, loadAvatar, resetAvatar }
})
