<script setup lang="ts">
// Plan of the patient: how many series of each assigned exercise per day, from the chosen day until the next plan
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useToast } from '@/composables/useToast'
import { EXERCISE_LIST } from '@/exercises/definitions'
import { settingsFor } from '@/services/exercise_service'
import { apiErrorMessage } from '@/services/profile_service'
import { TherapistService } from '@/services/therapist_service'
import { num } from '@/utils/journal'
import { formatDate, localDay } from '@/utils/profileFormat'
import type { ExerciseId, ExerciseSettings } from '@/types/exercise'

const props = defineProps<{ patientId: number; unavailable: ExerciseId[] }>()
const emit = defineEmits<{ saved: [] }>()
const { t } = useI18n()
const toast = useToast()

const MAX = 20
const date = ref(localDay(1))
const settings = ref<ExerciseSettings | null>(null)
const counts = ref<Partial<Record<ExerciseId, number>>>({})
/** Since when the shown plan has been in force; null — no plan yet */
const since = ref<string | null>(null)
const loaded = ref(false)
const error = ref<string | null>(null)
const saving = ref(false)

let request = 0
async function load() {
  const n = ++request
  error.value = null
  loaded.value = false
  if (!date.value) return
  try {
    const [plan, s] = await Promise.all([
      TherapistService.plan(props.patientId, date.value),
      settings.value ?? TherapistService.settings(props.patientId).then((r) => r.settings),
    ])
    if (n !== request) return // another day has been chosen
    settings.value = s
    since.value = plan.date
    counts.value = Object.fromEntries(plan.items.map((i) => [i.exerciseId, i.series]))
    loaded.value = true
  } catch (e) {
    if (n === request) error.value = apiErrorMessage(e, t('therapist.plan.loadError'))
  }
}
watch(date, load, { immediate: true })

/** Assigned exercises and those that are still in the plan */
const rows = computed(() =>
  EXERCISE_LIST.filter((e) => settings.value?.exercises.includes(e.id) || counts.value[e.id]).map((e) => {
    const own = settingsFor(settings.value!, e.id)
    return e.untilCleared
      ? { def: e, reps: t('therapist.plan.untilCleared'), hz: '—' }
      : { def: e, reps: own.repetitionsPerSeries, hz: num(own.targetFrequencyHz, 2) }
  }),
)
const items = computed(() =>
  rows.value.flatMap(({ def }) => (counts.value[def.id] ? [{ exerciseId: def.id, series: counts.value[def.id]! }] : [])),
)

function setCount(id: ExerciseId, e: Event) {
  const input = e.target as HTMLInputElement
  const v = Math.min(MAX, Math.max(0, Math.round(input.valueAsNumber || 0)))
  counts.value[id] = v
  input.value = String(v)
}

async function save() {
  saving.value = true
  try {
    since.value = (await TherapistService.savePlan(props.patientId, date.value, items.value)).date
    toast.success(t('therapist.plan.saved'))
    emit('saved')
  } catch (e) {
    toast.error(apiErrorMessage(e, t('therapist.plan.saveError')))
  } finally {
    saving.value = false
  }
}

const control =
  'h-11 rounded-lg border border-gray-300 bg-transparent px-3 text-sm text-gray-800 dark:border-gray-700 dark:text-white/90 dark:[color-scheme:dark]'
</script>

<template>
  <form class="space-y-5" data-testid="plan-form" @submit.prevent="save">
    <label class="flex flex-wrap items-center gap-3 text-sm text-gray-700 dark:text-gray-300">
      {{ t('therapist.plan.date') }}
      <input v-model="date" type="date" required :min="localDay()" :class="control" />
    </label>
    <p v-if="error" class="text-sm text-error-600 dark:text-error-500" role="alert">
      {{ error }} <button type="button" class="underline" @click="load">{{ t('common.tryAgain') }}</button>
    </p>
    <p v-else-if="!loaded" class="text-sm text-gray-600 dark:text-gray-400">{{ t('common.loading') }}</p>
    <template v-else>
      <p class="text-sm text-gray-600 dark:text-gray-400">
        <b class="block">{{ since ? t('therapist.plan.since', { date: formatDate(`${since}T00:00`) }) : t('therapist.plan.none') }}</b>
        {{ t('therapist.plan.help') }}
      </p>
      <div class="overflow-x-auto rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]">
        <table class="w-full text-left text-sm text-gray-700 dark:text-gray-300">
          <thead class="text-xs text-gray-500 dark:text-gray-400">
            <tr>
              <th v-for="c in ['exercise', 'series', 'repetitions', 'pace']" :key="c" scope="col" class="px-4 py-3 font-medium">{{ t(`therapist.plan.columns.${c}`) }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in rows" :key="r.def.id" class="border-t border-gray-100 dark:border-gray-800">
              <td class="px-4 py-3">
                {{ r.def.title }} <span class="text-gray-500 dark:text-gray-400">— {{ r.def.gameTitle }}</span>
                <span v-if="unavailable.includes(r.def.id)" class="block text-warning-700 dark:text-warning-400">⚠ {{ t('therapist.unavailable') }}</span>
              </td>
              <td class="px-4 py-3">
                <input
                  type="number"
                  min="0"
                  :max="MAX"
                  step="1"
                  :name="r.def.id"
                  :value="counts[r.def.id] ?? 0"
                  :aria-label="`${t('therapist.plan.columns.series')}: ${r.def.title} — ${r.def.gameTitle}`"
                  :class="[control, 'w-24']"
                  @change="setCount(r.def.id, $event)"
                />
              </td>
              <td class="px-4 py-3">{{ r.reps }}</td>
              <td class="px-4 py-3">{{ r.hz }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-if="items.length === 0" class="text-sm text-gray-600 dark:text-gray-400">{{ t('therapist.plan.rest') }}</p>
      <button type="submit" :disabled="saving" class="rounded-lg bg-brand-500 px-5 py-3 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-60">
        {{ t('therapist.plan.save') }}
      </button>
    </template>
  </form>
</template>
