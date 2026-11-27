<script setup lang="ts">
// «Мої дані та приватність»: права суб'єкта даних (GDPR ст. 15–21) — експорт, видалення акаунта,
// стан згоди, налаштування cookies, очищення даних цього браузера.
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { PrivacyService } from '@/services/privacy_service'
import { apiErrorMessage } from '@/services/profile_service'
import { useConsent } from '@/services/consent'
import { useToast } from '@/composables/useToast'
import { AuthStore } from '@/store/auth_store'
import { formatDate } from '@/utils/profileFormat'
import type { ExportFormat, PrivacyStatus } from '@/types/privacy'
import type { UserProfile } from '@/types/profile'

const props = defineProps<{ profile: UserProfile | null }>()

const router = useRouter()
const toast = useToast()
const { openPreferences } = useConsent()

const status = ref<PrivacyStatus | null>(null)
const loadError = ref<string | null>(null)
const exporting = ref<ExportFormat | null>(null)
const busy = ref(false)

// діалог видалення
const dialogOpen = ref(false)
const password = ref('')
const confirmed = ref(false)
const dialogError = ref<string | null>(null)
const needsPassword = computed(() => props.profile?.authProvider !== 'GOOGLE')

async function load() {
  loadError.value = null
  try {
    status.value = await PrivacyService.getStatus()
  } catch (error) {
    loadError.value = apiErrorMessage(error, 'Не вдалося завантажити налаштування приватності')
  }
}
onMounted(load)

async function exportData(format: ExportFormat) {
  exporting.value = format
  try {
    await PrivacyService.exportData(format)
    toast.success('Файл з вашими даними завантажено')
  } catch (error) {
    toast.error(apiErrorMessage(error, 'Не вдалося експортувати дані'))
  } finally {
    exporting.value = null
  }
}

async function acceptPolicy() {
  busy.value = true
  try {
    status.value = await PrivacyService.acceptPolicy()
    toast.success('Згоду з чинною Політикою конфіденційності збережено')
  } catch (error) {
    toast.error(apiErrorMessage(error, 'Не вдалося зберегти згоду'))
  } finally {
    busy.value = false
  }
}

function openDialog() {
  password.value = ''
  confirmed.value = false
  dialogError.value = null
  dialogOpen.value = true
}

async function requestDeletion() {
  if (!confirmed.value || (needsPassword.value && !password.value)) {
    dialogError.value = needsPassword.value ? 'Введіть пароль і підтвердьте видалення' : 'Підтвердьте видалення'
    return
  }
  busy.value = true
  dialogError.value = null
  try {
    const next = await PrivacyService.requestDeletion(needsPassword.value ? password.value : null)
    dialogOpen.value = false
    if (next === null) {
      AuthStore().logout()
      toast.success('Акаунт і всі персональні дані видалено')
      await router.push('/')
      return
    }
    status.value = next
    toast.info(`Акаунт буде видалено ${formatDate(next.deletionScheduledAt)}`)
  } catch (error) {
    dialogError.value = apiErrorMessage(error, 'Не вдалося надіслати запит на видалення')
  } finally {
    password.value = ''
    busy.value = false
  }
}

async function cancelDeletion() {
  busy.value = true
  try {
    status.value = await PrivacyService.cancelDeletion()
    toast.success('Запит на видалення скасовано')
  } catch (error) {
    toast.error(apiErrorMessage(error, 'Не вдалося скасувати запит'))
  } finally {
    busy.value = false
  }
}

function clearLocal() {
  if (!window.confirm('Видалити дані застосунку з цього браузера (результати гостя, налаштування, вибір щодо cookies)?')) return
  PrivacyService.clearLocalData()
  toast.success('Локальні дані видалено')
}

const btn =
  'inline-flex items-center justify-center rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-white/5'
</script>

<template>
  <section
    class="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6 dark:border-gray-800 dark:bg-white/[0.03]"
    aria-labelledby="privacy-card-title"
    data-testid="privacy-card"
  >
    <h3 id="privacy-card-title" class="text-lg font-semibold text-gray-800 dark:text-white/90">Мої дані та приватність</h3>

    <p v-if="loadError" class="mt-2 text-sm text-error-600 dark:text-error-500" role="alert">
      {{ loadError }} <button type="button" class="underline" @click="load">Спробувати ще раз</button>
    </p>

    <!-- запит на видалення в очікуванні -->
    <div
      v-if="status?.deletionRequestedAt"
      class="mt-4 rounded-xl border border-error-200 bg-error-50 p-4 text-sm text-error-700 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-400"
      role="status"
    >
      <p class="font-medium">Акаунт заплановано до видалення {{ formatDate(status.deletionScheduledAt) }}.</p>
      <p class="mt-1">До цієї дати ви можете скасувати запит або завантажити копію своїх даних.</p>
      <button type="button" :class="[btn, 'mt-3']" :disabled="busy" @click="cancelDeletion">Скасувати видалення</button>
    </div>

    <!-- згода з політикою -->
    <div class="mt-4 text-sm text-gray-600 dark:text-gray-400">
      <template v-if="status?.privacyAcceptedAt">
        Згоду з <router-link to="/privacy-policy" class="text-brand-500 underline">Політикою конфіденційності</router-link>
        (версія {{ status.privacyPolicyVersion }}) надано {{ formatDate(status.privacyAcceptedAt) }}.
      </template>
      <template v-else-if="status">
        Згоду з <router-link to="/privacy-policy" class="text-brand-500 underline">Політикою конфіденційності</router-link> не
        зафіксовано.
      </template>
      <div v-if="status && !status.consentUpToDate" class="mt-2">
        <p>Політику оновлено до версії {{ status.currentPolicyVersion }}. Ознайомтеся з нею та підтвердьте згоду.</p>
        <button type="button" :class="[btn, 'mt-2']" :disabled="busy" @click="acceptPolicy">Погоджуюся з чинною версією</button>
      </div>
    </div>

    <!-- експорт -->
    <div class="mt-5">
      <h4 class="text-sm font-medium text-gray-800 dark:text-white/90">Завантажити мої дані</h4>
      <p class="mt-1 text-sm text-gray-500 dark:text-gray-400">
        Профіль, результати вправ, калібрування та ігрові сесії у машиночитному форматі.
      </p>
      <div class="mt-2 flex flex-wrap gap-2">
        <button type="button" :class="btn" :disabled="exporting !== null" data-testid="export-json" @click="exportData('json')">
          {{ exporting === 'json' ? 'Готуємо…' : 'JSON' }}
        </button>
        <button type="button" :class="btn" :disabled="exporting !== null" data-testid="export-csv" @click="exportData('csv')">
          {{ exporting === 'csv' ? 'Готуємо…' : 'CSV (ZIP)' }}
        </button>
      </div>
    </div>

    <!-- cookies і локальні дані -->
    <div class="mt-5">
      <h4 class="text-sm font-medium text-gray-800 dark:text-white/90">Cookies і дані браузера</h4>
      <div class="mt-2 flex flex-wrap gap-2">
        <button type="button" :class="btn" @click="openPreferences">Налаштування cookies</button>
        <button type="button" :class="btn" @click="clearLocal">Очистити дані в цьому браузері</button>
      </div>
    </div>

    <!-- видалення -->
    <div v-if="!status?.deletionRequestedAt" class="mt-5 border-t border-gray-200 pt-5 dark:border-gray-800">
      <h4 class="text-sm font-medium text-gray-800 dark:text-white/90">Видалити акаунт</h4>
      <p class="mt-1 text-sm text-gray-500 dark:text-gray-400">
        Буде видалено акаунт і всі пов'язані дані: профіль, результати вправ, калібрування, ігрові сесії.
        <template v-if="status && status.deletionGraceDays > 0">
          Видалення відбудеться через {{ status.deletionGraceDays }} дн., до того запит можна скасувати.
        </template>
      </p>
      <button
        type="button"
        class="mt-2 inline-flex items-center justify-center rounded-lg border border-error-300 px-3 py-2 text-sm font-medium text-error-600 hover:bg-error-50 dark:border-error-500/40 dark:text-error-500 dark:hover:bg-error-500/10"
        data-testid="request-deletion"
        @click="openDialog"
      >
        Надіслати запит на видалення
      </button>
    </div>

    <p v-if="status && status.inactiveUserDays > 0" class="mt-4 text-xs text-gray-400">
      Профілі без входу понад {{ Math.round(status.inactiveUserDays / 30) }} міс. автоматично
      {{ status.inactiveAction === 'DELETE' ? 'видаляються' : 'знеособлюються' }}.
    </p>

    <!-- діалог підтвердження -->
    <Teleport to="body">
    <div
      v-if="dialogOpen"
      class="fixed inset-0 z-[100000] flex items-end justify-center bg-gray-900/50 sm:items-center sm:p-4"
      @click.self="dialogOpen = false"
      @keydown.esc="dialogOpen = false"
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-title"
        class="w-full max-w-md rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl sm:p-6 dark:bg-gray-900"
        @submit.prevent="requestDeletion"
      >
        <h2 id="delete-title" class="text-lg font-semibold text-gray-800 dark:text-white/90">Видалити акаунт?</h2>
        <p class="mt-2 text-sm text-gray-600 dark:text-gray-400">
          Цю дію не можна буде відмінити після
          {{ status && status.deletionGraceDays > 0 ? `закінчення ${status.deletionGraceDays} дн.` : 'підтвердження' }}.
          Радимо спершу завантажити копію даних.
        </p>
        <label v-if="needsPassword" class="mt-4 block text-sm font-medium text-gray-700 dark:text-gray-400" for="delete-password">
          Поточний пароль
          <input
            id="delete-password"
            v-model="password"
            type="password"
            autocomplete="current-password"
            class="mt-1.5 h-11 w-full rounded-lg border border-gray-300 bg-transparent px-4 text-sm text-gray-800 dark:border-gray-700 dark:text-white/90"
          />
        </label>
        <label class="mt-4 flex items-start gap-3 text-sm text-gray-600 dark:text-gray-400">
          <input v-model="confirmed" type="checkbox" class="mt-0.5 h-5 w-5 shrink-0 accent-error-500" />
          Я розумію, що мій акаунт і всі персональні дані буде остаточно видалено.
        </label>
        <p v-if="dialogError" class="mt-3 text-sm text-error-600 dark:text-error-500" role="alert">{{ dialogError }}</p>
        <div class="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" :class="btn" @click="dialogOpen = false">Скасувати</button>
          <button
            type="submit"
            :disabled="busy"
            class="rounded-lg bg-error-500 px-4 py-2 text-sm font-medium text-white hover:bg-error-600 disabled:opacity-60"
          >
            Видалити акаунт
          </button>
        </div>
      </form>
    </div>
    </Teleport>
  </section>
</template>
