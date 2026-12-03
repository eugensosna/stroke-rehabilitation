<script setup lang="ts">
// Change of the user's own password; a Google account without one creates its first password here
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { AuthStore } from '@/store/auth_store'
import { apiErrorMessage } from '@/services/profile_service'
import { useToast } from '@/composables/useToast'

// must match PasswordChangeRequest in the backend
const MIN_PASSWORD_LENGTH = 6

const props = defineProps<{ email: string; hasPassword: boolean }>()
const emit = defineEmits<{ created: [] }>()

const { t } = useI18n()
const toast = useToast()
const open = ref(false)
const current = ref('')
const next = ref('')
const repeat = ref('')
const busy = ref(false)
const error = ref<string | null>(null)

function close() {
  open.value = false
  current.value = next.value = repeat.value = ''
  error.value = null
}

async function save() {
  error.value = null
  if (next.value.length < MIN_PASSWORD_LENGTH) error.value = t('auth.errors.passwordLength', { n: MIN_PASSWORD_LENGTH })
  else if (next.value !== repeat.value) error.value = t('profile.password.mismatch')
  if (error.value) return
  busy.value = true
  try {
    await AuthStore().changePassword(props.hasPassword ? current.value : null, next.value)
    close()
    toast.success(t(props.hasPassword ? 'profile.password.changed' : 'profile.password.created'))
    if (!props.hasPassword) emit('created')
  } catch (e) {
    error.value = apiErrorMessage(e, t('profile.password.error'))
  } finally {
    busy.value = false
  }
}

const btn =
  'inline-flex items-center justify-center rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-white/5'
const input =
  'mt-1.5 h-11 w-full rounded-lg border border-gray-300 bg-transparent px-4 text-sm text-gray-800 dark:border-gray-700 dark:text-white/90'
const label = 'block text-sm font-medium text-gray-700 dark:text-gray-400'
</script>

<template>
  <section
    class="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6 dark:border-gray-800 dark:bg-white/[0.03]"
    aria-labelledby="password-card-title"
    data-testid="password-card"
  >
    <h3 id="password-card-title" class="text-lg font-semibold text-gray-800 dark:text-white/90">{{ t('profile.password.title') }}</h3>
    <p v-if="!hasPassword" class="mt-1 text-sm text-gray-500 dark:text-gray-400">{{ t('profile.password.google', { email }) }}</p>
    <button v-if="!open" type="button" :class="[btn, 'mt-3']" @click="open = true">{{ t(hasPassword ? 'profile.password.change' : 'profile.password.create') }}</button>
    <form v-else class="mt-4 space-y-4" @submit.prevent="save">
      <!-- lets password managers update the right account -->
      <input type="text" autocomplete="username" :value="email" readonly hidden />
      <label v-if="hasPassword" :class="label">
        {{ t('profile.password.current') }}
        <input v-model="current" name="currentPassword" type="password" required autocomplete="current-password" :class="input" />
      </label>
      <label :class="label">
        {{ t('profile.password.new') }}
        <input v-model="next" name="newPassword" type="password" required maxlength="128" autocomplete="new-password" :class="input" />
      </label>
      <label :class="label">
        {{ t('profile.password.repeat') }}
        <input v-model="repeat" name="repeatPassword" type="password" required maxlength="128" autocomplete="new-password" :class="input" />
      </label>
      <p class="text-sm text-gray-500 dark:text-gray-400">{{ t('profile.password.hint', { n: MIN_PASSWORD_LENGTH }) }}</p>
      <p v-if="error" class="text-sm text-error-600 dark:text-error-500" role="alert">{{ error }}</p>
      <div class="flex gap-2">
        <button type="submit" :disabled="busy" class="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-60">
          {{ t('common.saveChanges') }}
        </button>
        <button type="button" :class="btn" @click="close">{{ t('common.cancel') }}</button>
      </div>
    </form>
  </section>
</template>
