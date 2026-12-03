<script setup lang="ts">
// Patients who granted the specialist access: search, last session, sessions per week, unavailable exercises
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AdminLayout from '@/components/layout/AdminLayout.vue'
import InvitePanel from '@/components/therapist/InvitePanel.vue'
import EmptyState from '@/components/user-profile/EmptyState.vue'
import { apiErrorMessage } from '@/services/profile_service'
import { TherapistService } from '@/services/therapist_service'
import { alertText, num } from '@/utils/journal'
import { formatDate } from '@/utils/profileFormat'
import type { PatientSummary } from '@/types/therapist'

const { t } = useI18n()
const patients = ref<PatientSummary[] | null>(null)
const error = ref<string | null>(null)
const query = ref('')

async function load() {
  error.value = null
  try {
    patients.value = await TherapistService.patients()
  } catch (e) {
    error.value = apiErrorMessage(e, t('therapist.patients.loadError'))
  }
}
onMounted(load)

const rows = computed(() => {
  const q = query.value.trim().toLocaleLowerCase()
  return (patients.value ?? []).filter((p) => `${p.fullName} ${p.email}`.toLocaleLowerCase().includes(q))
})
</script>

<template>
  <AdminLayout>
    <div class="space-y-5">
      <div class="flex flex-wrap items-center gap-4">
        <h1 class="text-2xl font-semibold text-gray-800 dark:text-white/90">{{ t('therapist.patients.title') }}</h1>
        <input
          v-if="patients?.length"
          v-model="query"
          type="search"
          :placeholder="t('therapist.patients.search')"
          :aria-label="t('therapist.patients.search')"
          class="ml-auto h-11 w-full max-w-xs rounded-lg border border-gray-300 bg-transparent px-4 text-sm text-gray-800 dark:border-gray-700 dark:text-white/90"
        />
      </div>

      <InvitePanel />

      <EmptyState v-if="error" icon="⚠️" :title="t('therapist.patients.loadError')" :text="error" :action-text="t('common.tryAgain')" @action="load" />
      <p v-else-if="!patients" class="text-sm text-gray-600 dark:text-gray-400">{{ t('common.loading') }}</p>
      <EmptyState v-else-if="patients.length === 0" icon="👥" :title="t('therapist.patients.empty')" :text="t('therapist.patients.emptyText')" />
      <div v-else class="overflow-x-auto rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]">
        <table class="w-full text-left text-sm text-gray-700 dark:text-gray-300" data-testid="patients">
          <thead class="border-b border-gray-200 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
            <tr>
              <th v-for="c in ['name', 'last', 'sessions', 'plan', 'success', 'calibration', 'attention']" :key="c" scope="col" class="px-4 py-3 font-medium">
                {{ t(`therapist.patients.columns.${c}`) }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in rows" :key="p.id" class="border-t border-gray-100 dark:border-gray-800">
              <td class="px-4 py-3">
                <router-link :to="`/therapist/patients/${p.id}`" class="font-medium text-brand-600 hover:underline dark:text-brand-400">{{ p.fullName }}</router-link>
                <span class="block text-xs text-gray-500 dark:text-gray-400">{{ p.email }}</span>
              </td>
              <td class="px-4 py-3">{{ p.lastSeriesAt ? formatDate(p.lastSeriesAt) : t('therapist.patients.never') }}</td>
              <td class="px-4 py-3">{{ p.sessionsLast7Days }}</td>
              <td class="px-4 py-3">{{ p.plannedLast7Days ? t('therapist.patients.planDone', { n: p.plannedDoneLast7Days, total: p.plannedLast7Days }) : t('therapist.patients.noPlan', { n: p.seriesLast7Days }) }}</td>
              <td class="px-4 py-3">{{ p.successRatePct === null ? '—' : `${num(p.successRatePct)} %` }}</td>
              <td class="px-4 py-3">{{ p.calibration ? formatDate(p.calibration.createdAt) : '—' }}</td>
              <td class="px-4 py-3">
                <ul v-if="p.alerts.length" class="space-y-1 text-warning-700 dark:text-warning-400" data-testid="alerts">
                  <li v-for="a in p.alerts" :key="a.type">⚠ {{ alertText(a) }}</li>
                </ul>
                <template v-else>—</template>
              </td>
            </tr>
            <tr v-if="rows.length === 0">
              <td colspan="7" class="px-4 py-6 text-center">{{ t('therapist.patients.notFound') }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </AdminLayout>
</template>
