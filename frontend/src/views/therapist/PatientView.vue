<script setup lang="ts">
// Patient card: session journal, progress, tracking quality, exercise settings
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import AdminLayout from '@/components/layout/AdminLayout.vue'
import EmptyState from '@/components/user-profile/EmptyState.vue'
import PeriodTabs from '@/components/user-profile/PeriodTabs.vue'
import CalibrationHistory from '@/components/therapist/CalibrationHistory.vue'
import PlanForm from '@/components/therapist/PlanForm.vue'
import ProgressCharts from '@/components/therapist/ProgressCharts.vue'
import SeriesJournal from '@/components/therapist/SeriesJournal.vue'
import SettingsForm from '@/components/therapist/SettingsForm.vue'
import TrackingCharts from '@/components/therapist/TrackingCharts.vue'
import { apiErrorMessage } from '@/services/profile_service'
import { MAX_SERIES, TherapistService } from '@/services/therapist_service'
import { alertText } from '@/utils/journal'
import { formatDate } from '@/utils/profileFormat'
import type { CalibrationRecord, SeriesRecord } from '@/types/exercise'
import type { StatsPeriod } from '@/types/profile'
import type { PatientSummary } from '@/types/therapist'

const props = defineProps<{ id: number }>()
const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const TABS = ['journal', 'progress', 'tracking', 'calibrations', 'plan', 'settings'] as const
type Tab = (typeof TABS)[number]
/** The tab is kept in the address so that a reload does not lose it */
const tab = computed<Tab>({
  get: () => TABS.find((x) => x === route.query.tab) ?? 'journal',
  set: (v) => void router.replace({ query: { tab: v } }),
})

const patient = ref<PatientSummary | null>(null)
const calibrations = ref<CalibrationRecord[]>([])
const series = ref<SeriesRecord[]>([])
const period = ref<StatsPeriod>('30d')
const from = ref<Date | null>(null)
const loading = ref(false)
const error = ref<string | null>(null)

/** Start of the period: local midnight, today included */
function periodStart(p: StatsPeriod): Date | null {
  if (p === 'all') return null
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - (p === '7d' ? 6 : 29))
  return d
}

let request = 0
async function load() {
  const n = ++request
  const start = periodStart(period.value)
  loading.value = true
  error.value = null
  try {
    const [p, c, s] = await Promise.all([
      TherapistService.patient(props.id),
      TherapistService.calibrations(props.id),
      TherapistService.series(props.id, start),
    ])
    if (n !== request) return // the period or the patient has changed
    patient.value = p
    calibrations.value = c
    series.value = s
    from.value = start
  } catch (e) {
    if (n === request) error.value = apiErrorMessage(e, t('therapist.patient.loadError'))
  } finally {
    if (n === request) loading.value = false
  }
}
watch([() => props.id, period], load, { immediate: true })

const unavailable = computed(
  () => patient.value?.alerts.find((a) => a.type === 'EXERCISE_UNAVAILABLE')?.exercises ?? [],
)
/** Tabs that depend on the period */
const hasPeriod = computed(() => ['journal', 'progress', 'tracking'].includes(tab.value))
</script>

<template>
  <AdminLayout>
    <div class="space-y-5">
      <router-link to="/therapist/patients" class="text-sm text-brand-600 hover:underline dark:text-brand-400">← {{ t('therapist.patients.title') }}</router-link>

      <EmptyState v-if="error" icon="⚠️" :title="t('therapist.patient.loadError')" :text="error" :action-text="t('common.tryAgain')" @action="load" />
      <p v-else-if="!patient" class="text-sm text-gray-600 dark:text-gray-400">{{ t('common.loading') }}</p>
      <template v-else>
        <header>
          <div class="flex flex-wrap items-center gap-4">
            <h1 class="text-2xl font-semibold text-gray-800 dark:text-white/90">{{ patient.fullName }}</h1>
            <router-link
              :to="`/therapist/patients/${id}/report`"
              class="ml-auto inline-flex h-11 items-center rounded-lg border border-gray-300 px-4 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-white/5"
            >
              {{ t('therapist.report.open') }}
            </router-link>
          </div>
          <p class="mt-1 text-sm text-gray-600 dark:text-gray-400">
            {{ patient.email }} · {{ t('therapist.patient.assigned', { date: formatDate(patient.assignedAt) }) }}
          </p>
          <p class="mt-1 text-sm text-gray-600 dark:text-gray-400">
            {{ t('therapist.patients.columns.last') }}: {{ patient.lastSeriesAt ? formatDate(patient.lastSeriesAt) : t('therapist.patients.never') }} ·
            {{ t('therapist.patients.columns.sessions') }}: {{ patient.sessionsLast7Days }}
            <template v-if="patient.plannedLast7Days">
              · {{ t('therapist.patients.columns.plan') }}: {{ t('therapist.patients.planDone', { n: patient.plannedDoneLast7Days, total: patient.plannedLast7Days }) }}
            </template>
          </p>
          <ul v-if="patient.alerts.length" class="mt-2 space-y-1 text-sm text-warning-700 dark:text-warning-400" role="status">
            <li v-for="a in patient.alerts" :key="a.type">⚠ {{ alertText(a) }}</li>
          </ul>
        </header>

        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 dark:border-gray-800">
          <div class="flex flex-wrap" role="tablist">
            <button
              v-for="x in TABS"
              :key="x"
              type="button"
              role="tab"
              :aria-selected="tab === x"
              class="-mb-px border-b-2 px-4 py-3 text-sm font-medium"
              :class="
                tab === x
                  ? 'border-brand-500 text-brand-600 dark:text-brand-400'
                  : 'border-transparent text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white'
              "
              @click="tab = x"
            >
              {{ t(`therapist.tabs.${x}`) }}
            </button>
          </div>
          <PeriodTabs v-if="hasPeriod" v-model="period" class="mb-2" :disabled="loading" />
        </div>

        <p v-if="series.length >= MAX_SERIES && hasPeriod" class="text-sm text-gray-600 dark:text-gray-400">
          {{ t('therapist.truncated', { n: MAX_SERIES }) }}
        </p>
        <div role="tabpanel" :class="{ 'opacity-60': loading }">
          <SeriesJournal v-if="tab === 'journal'" :series="series" :patient-name="patient.fullName" />
          <ProgressCharts v-else-if="tab === 'progress'" :series="series" :calibrations="calibrations" :from="from" />
          <TrackingCharts v-else-if="tab === 'tracking'" :series="series" />
          <CalibrationHistory v-else-if="tab === 'calibrations'" :calibrations="calibrations" />
          <PlanForm v-else-if="tab === 'plan'" :key="`plan-${id}`" :patient-id="id" :unavailable="unavailable" @saved="load" />
          <SettingsForm v-else :key="id" :patient-id="id" :unavailable="unavailable" @saved="load" />
        </div>
      </template>
    </div>
  </AdminLayout>
</template>
