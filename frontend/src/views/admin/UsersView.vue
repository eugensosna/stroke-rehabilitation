<script setup lang="ts">
// Accounts for the administrator: list, new user, change of the role
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AdminLayout from '@/components/layout/AdminLayout.vue'
import EmptyState from '@/components/user-profile/EmptyState.vue'
import { useToast } from '@/composables/useToast'
import { apiErrorMessage } from '@/services/profile_service'
import { AdminUserService } from '@/services/user_service'
import { formatDate } from '@/utils/profileFormat'
import { currentEmail, type UserRole } from '@/utils/role'
import type { AdminUser, NewUser } from '@/types/user'

const ROLES: UserRole[] = ['PATIENT', 'SPECIALIST', 'ADMIN']
// must match AdminUserRequest in the backend
const MIN_PASSWORD_LENGTH = 6

const { t } = useI18n()
const toast = useToast()
const me = currentEmail()
const users = ref<AdminUser[] | null>(null)
const error = ref<string | null>(null)
const query = ref('')
const busy = ref(false)

async function load() {
  error.value = null
  try {
    users.value = await AdminUserService.list()
  } catch (e) {
    error.value = apiErrorMessage(e, t('admin.users.loadError'))
  }
}
onMounted(load)

const rows = computed(() => {
  const q = query.value.trim().toLocaleLowerCase()
  return (users.value ?? []).filter((u) => `${u.fullName} ${u.email}`.toLocaleLowerCase().includes(q))
})

async function changeRole(user: AdminUser, e: Event) {
  const select = e.target as HTMLSelectElement
  const role = select.value as UserRole
  select.value = user.role // the new role is shown only after it has been saved
  const question = t('admin.users.confirmRole', { name: user.fullName, label: t(`admin.roles.${role}`) })
  if (!window.confirm(user.role === 'SPECIALIST' ? `${question}\n${t('admin.users.losesPatients')}` : question)) return
  busy.value = true
  try {
    await AdminUserService.setRole(user.id, role)
    user.role = role
    toast.success(t('admin.users.roleChanged'))
  } catch (err) {
    toast.error(apiErrorMessage(err, t('admin.users.roleError')))
  } finally {
    busy.value = false
  }
}

const empty = (): NewUser => ({ fullName: '', email: '', password: '', role: 'PATIENT' })
const form = ref<NewUser | null>(null)
const formError = ref<string | null>(null)

async function create() {
  if (!form.value) return
  busy.value = true
  formError.value = null
  try {
    const created = await AdminUserService.create(form.value)
    users.value?.push(created)
    form.value = null
    toast.success(t('admin.users.created', { name: created.fullName }))
  } catch (e) {
    formError.value = apiErrorMessage(e, t('admin.users.createError'))
  } finally {
    busy.value = false
  }
}

const control =
  'h-11 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 disabled:opacity-60 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90'
const primary = 'h-11 rounded-lg bg-brand-500 px-4 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-60'
</script>

<template>
  <AdminLayout>
    <div class="space-y-5">
      <div class="flex flex-wrap items-center gap-4">
        <h1 class="mr-auto text-2xl font-semibold text-gray-800 dark:text-white/90">{{ t('admin.users.title') }}</h1>
        <input v-model="query" type="search" :placeholder="t('admin.users.search')" :aria-label="t('admin.users.search')" :class="[control, 'w-full max-w-xs']" />
        <button v-if="!form" type="button" :class="primary" @click="form = empty()">{{ t('admin.users.add') }}</button>
      </div>

      <form
        v-if="form"
        class="space-y-4 rounded-2xl border border-gray-200 bg-white p-5 text-sm text-gray-700 dark:border-gray-800 dark:bg-white/[0.03] dark:text-gray-300"
        data-testid="new-user"
        @submit.prevent="create"
      >
        <h2 class="text-lg font-semibold text-gray-800 dark:text-white/90">{{ t('admin.users.add') }}</h2>
        <div class="grid gap-4 sm:grid-cols-2">
          <label class="flex flex-col gap-1.5">{{ t('admin.users.columns.name') }}
            <input v-model="form.fullName" name="fullName" required maxlength="255" autocomplete="off" :class="control" />
          </label>
          <label class="flex flex-col gap-1.5">{{ t('admin.users.columns.email') }}
            <input v-model="form.email" name="email" type="email" required maxlength="255" autocomplete="off" :class="control" />
          </label>
          <label class="flex flex-col gap-1.5">{{ t('auth.password') }}
            <input v-model="form.password" name="password" type="password" required :minlength="MIN_PASSWORD_LENGTH" maxlength="128" autocomplete="new-password" :class="control" />
            <span class="text-xs text-gray-500 dark:text-gray-400">{{ t('admin.users.passwordHint', { n: MIN_PASSWORD_LENGTH }) }}</span>
          </label>
          <label class="flex flex-col gap-1.5">{{ t('admin.users.columns.role') }}
            <select v-model="form.role" name="role" :class="control">
              <option v-for="r in ROLES" :key="r" :value="r">{{ t(`admin.roles.${r}`) }}</option>
            </select>
          </label>
        </div>
        <p v-if="formError" class="text-error-600 dark:text-error-500" role="alert">{{ formError }}</p>
        <div class="flex gap-3">
          <button type="submit" :disabled="busy" :class="primary">{{ t('admin.users.create') }}</button>
          <button type="button" :class="control" @click="((form = null), (formError = null))">{{ t('admin.users.cancel') }}</button>
        </div>
      </form>

      <EmptyState v-if="error" icon="⚠️" :title="t('admin.users.loadError')" :text="error" :action-text="t('common.tryAgain')" @action="load" />
      <p v-else-if="!users" class="text-sm text-gray-600 dark:text-gray-400">{{ t('common.loading') }}</p>
      <div v-else class="overflow-x-auto rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]">
        <table class="w-full text-left text-sm text-gray-700 dark:text-gray-300" data-testid="users">
          <thead class="text-xs text-gray-500 dark:text-gray-400">
            <tr>
              <th v-for="c in ['name', 'role', 'registered', 'lastLogin']" :key="c" scope="col" class="px-4 py-3 font-medium">{{ t(`admin.users.columns.${c}`) }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="u in rows" :key="u.id" class="border-t border-gray-100 dark:border-gray-800">
              <td class="px-4 py-3">
                <span class="font-medium text-gray-800 dark:text-white/90">{{ u.fullName }}</span>
                <span v-if="u.email === me"> ({{ t('admin.users.you') }})</span>
                <span class="block text-xs text-gray-500 dark:text-gray-400">{{ u.email }}</span>
              </td>
              <td class="px-4 py-3">
                <select
                  :value="u.role"
                  :disabled="busy || u.email === me"
                  :aria-label="`${t('admin.users.columns.role')}: ${u.fullName}`"
                  :class="control"
                  @change="changeRole(u, $event)"
                >
                  <option v-for="r in ROLES" :key="r" :value="r">{{ t(`admin.roles.${r}`) }}</option>
                </select>
              </td>
              <td class="px-4 py-3">{{ formatDate(u.registeredAt) }}</td>
              <td class="px-4 py-3">{{ u.lastLoginAt ? formatDate(u.lastLoginAt) : t('admin.users.never') }}</td>
            </tr>
            <tr v-if="rows.length === 0">
              <td colspan="4" class="px-4 py-6 text-center">{{ t('admin.users.notFound') }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </AdminLayout>
</template>
