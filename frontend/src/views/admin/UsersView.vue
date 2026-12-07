<script setup lang="ts">
// Accounts for the administrator: list, new user, change of the role, new password,
// donation receipts and playing without the Warship page
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AdminLayout from '@/components/layout/AdminLayout.vue'
import EmptyState from '@/components/user-profile/EmptyState.vue'
import { useToast } from '@/composables/useToast'
import { apiErrorMessage } from '@/services/profile_service'
import { AdminUserService } from '@/services/user_service'
import { AdminWarshipService } from '@/services/warship_service'
import { formatDate } from '@/utils/profileFormat'
import { currentEmail, type UserRole } from '@/utils/role'
import type { AdminUser, NewUser } from '@/types/user'
import type { AdminDonationProof, ProofFile } from '@/types/warship'

const ROLES: UserRole[] = ['PATIENT', 'SPECIALIST', 'ADMIN']
// must match AdminUserRequest and AdminPasswordRequest in the backend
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

const proofs = ref<AdminDonationProof[]>([])
const proofsError = ref<string | null>(null)

async function loadProofs() {
  proofsError.value = null
  try {
    proofs.value = await AdminWarshipService.pending()
  } catch (e) {
    proofsError.value = apiErrorMessage(e, t('donation.admin.loadError'))
  }
}
onMounted(loadProofs)

/** The receipt being viewed; a PDF is opened through a blob URL */
const viewed = ref<(ProofFile & { name: string; blobUrl: string | null }) | null>(null)

function closeViewer() {
  if (viewed.value?.blobUrl) URL.revokeObjectURL(viewed.value.blobUrl)
  viewed.value = null
}
onUnmounted(closeViewer)

async function viewProof(p: AdminDonationProof) {
  busy.value = true
  try {
    const file = await AdminWarshipService.file(p.userId)
    let blobUrl: string | null = null
    if (file.contentType === 'application/pdf') blobUrl = URL.createObjectURL(await (await fetch(file.dataUrl)).blob())
    closeViewer()
    viewed.value = { ...file, name: p.fullName, blobUrl }
  } catch (e) {
    toast.error(apiErrorMessage(e, t('donation.admin.error')))
  } finally {
    busy.value = false
  }
}

async function decide(p: AdminDonationProof, approve: boolean) {
  const question = t(approve ? 'donation.admin.confirmApprove' : 'donation.admin.confirmReject', { name: p.fullName })
  if (!window.confirm(question)) return
  busy.value = true
  try {
    await (approve ? AdminWarshipService.approve(p.userId) : AdminWarshipService.reject(p.userId))
    proofs.value = proofs.value.filter((x) => x.userId !== p.userId)
    const user = users.value?.find((u) => u.id === p.userId)
    if (user && approve) user.warshipExempt = true
    toast.success(t(approve ? 'donation.admin.approved' : 'donation.admin.rejected'))
  } catch (e) {
    toast.error(apiErrorMessage(e, t('donation.admin.error')))
  } finally {
    busy.value = false
  }
}

async function toggleExempt(user: AdminUser, e: Event) {
  const box = e.target as HTMLInputElement
  const exempt = box.checked
  box.checked = user.warshipExempt // shown only after it has been saved
  busy.value = true
  try {
    await AdminWarshipService.setExempt(user.id, exempt)
    user.warshipExempt = exempt
    toast.success(t(exempt ? 'donation.admin.exemptOn' : 'donation.admin.exemptOff', { name: user.fullName }))
  } catch (err) {
    toast.error(apiErrorMessage(err, t('donation.admin.error')))
  } finally {
    busy.value = false
  }
}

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

/** For whom the new password is being set */
const target = ref<AdminUser | null>(null)
const newPassword = ref('')
const passwordError = ref<string | null>(null)
const passwordInput = ref<HTMLInputElement | null>(null)

async function openPassword(user: AdminUser) {
  target.value = user
  newPassword.value = ''
  passwordError.value = null
  await nextTick()
  passwordInput.value?.focus()
}

function closePassword() {
  target.value = null
  newPassword.value = ''
}

async function setPassword() {
  if (!target.value) return
  busy.value = true
  passwordError.value = null
  try {
    await AdminUserService.setPassword(target.value.id, newPassword.value)
    toast.success(t('admin.users.passwordSet', { name: target.value.fullName }))
    closePassword()
  } catch (e) {
    passwordError.value = apiErrorMessage(e, t('admin.users.passwordError'))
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

      <section
        v-if="proofsError || proofs.length"
        class="rounded-2xl border border-gray-200 bg-white p-5 text-sm text-gray-700 dark:border-gray-800 dark:bg-white/[0.03] dark:text-gray-300"
        data-testid="donation-proofs"
      >
        <h2 class="text-lg font-semibold text-gray-800 dark:text-white/90">{{ t('donation.admin.title') }}</h2>
        <p v-if="proofsError" class="mt-2 text-error-600 dark:text-error-500" role="alert">
          {{ proofsError }}
          <button type="button" class="ml-1 underline" @click="loadProofs">{{ t('common.tryAgain') }}</button>
        </p>
        <ul v-else class="mt-3 divide-y divide-gray-100 dark:divide-gray-800">
          <li v-for="p in proofs" :key="p.userId" class="flex flex-wrap items-center gap-3 py-3">
            <div class="mr-auto min-w-0">
              <span class="font-medium text-gray-800 dark:text-white/90">{{ p.fullName }}</span>
              <span class="block text-xs text-gray-500 dark:text-gray-400">{{ p.email }} · {{ formatDate(p.submittedAt) }} · {{ p.fileName }}</span>
              <span v-if="p.comment" class="mt-1 block break-words">{{ p.comment }}</span>
            </div>
            <button type="button" :disabled="busy" :class="control" @click="viewProof(p)">{{ t('donation.admin.view') }}</button>
            <button type="button" :disabled="busy" :class="primary" @click="decide(p, true)">{{ t('donation.admin.approve') }}</button>
            <button type="button" :disabled="busy" :class="control" @click="decide(p, false)">{{ t('donation.admin.reject') }}</button>
          </li>
        </ul>
      </section>

      <EmptyState v-if="error" icon="⚠️" :title="t('admin.users.loadError')" :text="error" :action-text="t('common.tryAgain')" @action="load" />
      <p v-else-if="!users" class="text-sm text-gray-600 dark:text-gray-400">{{ t('common.loading') }}</p>
      <div v-else class="overflow-x-auto rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]">
        <table class="w-full text-left text-sm text-gray-700 dark:text-gray-300" data-testid="users">
          <thead class="text-xs text-gray-500 dark:text-gray-400">
            <tr>
              <th v-for="c in ['name', 'role', 'registered', 'lastLogin']" :key="c" scope="col" class="px-4 py-3 font-medium">{{ t(`admin.users.columns.${c}`) }}</th>
              <th scope="col" class="px-4 py-3 font-medium">{{ t('donation.admin.column') }}</th>
              <th scope="col" class="px-4 py-3 font-medium"><span class="sr-only">{{ t('admin.users.setPassword') }}</span></th>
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
              <td class="px-4 py-3">
                <input
                  type="checkbox"
                  :checked="u.warshipExempt"
                  :disabled="busy"
                  :aria-label="`${t('donation.admin.column')}: ${u.fullName}`"
                  class="h-5 w-5 rounded border-gray-300 dark:border-gray-700"
                  @change="toggleExempt(u, $event)"
                />
              </td>
              <td class="px-4 py-3 text-right">
                <button
                  v-if="u.email !== me"
                  type="button"
                  :disabled="busy"
                  :aria-label="`${t('admin.users.setPassword')}: ${u.fullName}`"
                  :class="[control, 'whitespace-nowrap']"
                  @click="openPassword(u)"
                >
                  {{ t('admin.users.setPassword') }}
                </button>
              </td>
            </tr>
            <tr v-if="rows.length === 0">
              <td colspan="6" class="px-4 py-6 text-center">{{ t('admin.users.notFound') }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <Teleport to="body">
      <div
        v-if="viewed"
        class="fixed inset-0 z-[100000] flex items-end justify-center bg-gray-900/50 sm:items-center sm:p-4"
        @click.self="closeViewer"
        @keydown.esc="closeViewer"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="proof-title"
          class="flex max-h-[90vh] w-full max-w-3xl flex-col gap-4 rounded-t-2xl bg-white p-5 text-sm text-gray-700 shadow-xl sm:rounded-2xl sm:p-6 dark:bg-gray-900 dark:text-gray-300"
          data-testid="proof-viewer"
        >
          <h2 id="proof-title" class="text-lg font-semibold text-gray-800 dark:text-white/90">{{ viewed.name }} · {{ viewed.fileName }}</h2>
          <img v-if="viewed.contentType.startsWith('image/')" :src="viewed.dataUrl" :alt="viewed.fileName" class="min-h-0 flex-1 rounded-lg object-contain" />
          <a v-else-if="viewed.blobUrl" :href="viewed.blobUrl" target="_blank" rel="noopener" :class="[primary, 'inline-flex items-center self-start']">{{ t('donation.admin.openPdf') }}</a>
          <div class="flex justify-end">
            <button type="button" :class="control" @click="closeViewer">{{ t('donation.admin.close') }}</button>
          </div>
        </div>
      </div>
    </Teleport>

    <Teleport to="body">
      <div
        v-if="target"
        class="fixed inset-0 z-[100000] flex items-end justify-center bg-gray-900/50 sm:items-center sm:p-4"
        @click.self="closePassword"
        @keydown.esc="closePassword"
      >
        <form
          role="dialog"
          aria-modal="true"
          aria-labelledby="set-password-title"
          class="w-full max-w-md space-y-4 rounded-t-2xl bg-white p-5 text-sm text-gray-700 shadow-xl sm:rounded-2xl sm:p-6 dark:bg-gray-900 dark:text-gray-300"
          data-testid="set-password"
          @submit.prevent="setPassword"
        >
          <h2 id="set-password-title" class="text-lg font-semibold text-gray-800 dark:text-white/90">{{ t('admin.users.setPassword') }}</h2>
          <p>{{ target.fullName }} <span class="block text-gray-500 dark:text-gray-400">{{ target.email }}</span></p>
          <label class="flex flex-col gap-1.5">{{ t('profile.password.new') }}
            <!-- plain text: the administrator has to pass the password on -->
            <input ref="passwordInput" v-model="newPassword" name="newPassword" type="text" required :minlength="MIN_PASSWORD_LENGTH" maxlength="128" autocomplete="off" autocapitalize="off" spellcheck="false" :class="control" />
          </label>
          <p class="text-gray-500 dark:text-gray-400">{{ t('admin.users.setPasswordHint', { n: MIN_PASSWORD_LENGTH }) }}</p>
          <p v-if="passwordError" class="text-error-600 dark:text-error-500" role="alert">{{ passwordError }}</p>
          <div class="flex justify-end gap-3">
            <button type="button" :class="control" @click="closePassword">{{ t('admin.users.cancel') }}</button>
            <button type="submit" :disabled="busy" :class="primary">{{ t('common.saveChanges') }}</button>
          </div>
        </form>
      </div>
    </Teleport>
  </AdminLayout>
</template>
