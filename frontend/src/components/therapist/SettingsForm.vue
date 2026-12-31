<script setup lang="ts">
// Exercise settings of the patient: assigned exercises, level bounds and steps, isolation, minimum ranges
import { computed, onMounted, ref, toRaw } from 'vue'
import { useI18n } from 'vue-i18n'
import { localeTag } from '@/i18n'
import { useToast } from '@/composables/useToast'
import { EXERCISE_LIST, EXERCISES } from '@/exercises/definitions'
import { levelThresholds } from '@/model/adaptation'
import { apiErrorMessage } from '@/services/profile_service'
import { TherapistService } from '@/services/therapist_service'
import { withDefaultSettings } from '@/services/exercise_service'
import { exerciseTitle, metricLabel, num } from '@/utils/journal'
import {
  editableSettings, ISOLATION_FIELDS, levelFields, RANGE_FIELDS, readField, seriesFields, validateSettings, writeField, type SettingsField,
} from '@/utils/settingsForm'
import type { ControlMetric, ExerciseConfig, ExerciseId, ExerciseSettings, RollDirection } from '@/types/exercise'

const props = defineProps<{ patientId: number; unavailable: ExerciseId[] }>()
const emit = defineEmits<{ saved: [] }>()
const { t } = useI18n()
const toast = useToast()

const settings = ref<ExerciseSettings | null>(null)
const isDefault = ref(false)
const error = ref<string | null>(null)
const saving = ref(false)

async function load() {
  error.value = null
  try {
    const r = await TherapistService.settings(props.patientId)
    settings.value = editableSettings(r.settings)
    isDefault.value = r.isDefault
  } catch (e) {
    error.value = apiErrorMessage(e, t('therapist.settings.loadError'))
  }
}
onMounted(load)

const errors = computed(() => (settings.value ? validateSettings(settings.value) : []))
/** The exercise whose own values are edited */
const exercise = ref<ExerciseId>(EXERCISE_LIST[0]!.id)
const own = computed<ExerciseConfig>(() => settings.value!.perExercise![exercise.value]!)
const hasErrors = (id: ExerciseId) => errors.value.some((e) => e.exercise === id)
const errorOf = (path: string) => {
  const e = errors.value.find((x) => x.path === path && (!x.exercise || x.exercise === exercise.value))
  return e ? t(`therapist.settings.errors.${e.code}`, { min: e.min?.toLocaleString(localeTag()), max: e.max?.toLocaleString(localeTag()) }) : null
}
function applyToAll() {
  for (const e of EXERCISE_LIST) settings.value!.perExercise![e.id] = structuredClone(toRaw(own.value))
  toast.success(t('therapist.settings.applied'))
}

/** Own values of the selected exercise, then the values common to all exercises */
const groups = computed<{ id: string; fields: SettingsField[]; target: ExerciseSettings | ExerciseConfig }[]>(() => [
  { id: 'series', fields: seriesFields(exercise.value), target: own.value },
  { id: 'levels', fields: levelFields(exercise.value), target: own.value },
  { id: 'isolation', fields: ISOLATION_FIELDS, target: settings.value! },
  { id: 'ranges', fields: RANGE_FIELDS, target: settings.value! },
].filter((g) => g.fields.length > 0))
const metricName = (m: string) =>
  m === 'R' ? t('therapist.settings.fields.rotation') : m === 'O' ? t('therapist.settings.fields.openness') : t(m.startsWith('d') ? 'therapist.settings.fields.distance' : 'therapist.settings.fields.flexion', { name: t(`fingers.${m.slice(-1)}`) })
const label = (f: SettingsField) =>
  f.path.startsWith('isolationMin.')
    ? t(`fingers.${f.path.split('.')[1]}`)
    : f.path.startsWith('dxMinByMetric.')
      ? `${metricLabel(f.path.split('.')[1] as ControlMetric)} — ${metricName(f.path.split('.')[1]!)}`
      : t(`therapist.settings.fields.${f.path.split('.').pop()}`)
const unit = (f: SettingsField) =>
  f.unit === 's' ? t('therapist.units.sec') : f.unit === 'Hz' ? t('therapist.units.hz') : (f.unit ?? (f.path.startsWith('dxMin') ? t('therapist.units.s') : ''))

/** Goal of the first and the last level, so that the effect of the steps is visible */
const preview = computed(() => {
  if (!settings.value || hasErrors(exercise.value) || EXERCISES[exercise.value].control) return []
  const s = own.value
  return [s.levels.Lmin, s.levels.Lmax].map((level) => {
    const th = levelThresholds(level, s.levels)
    return { level, goal: num(th.thetaG * 100), hold: num(th.tHold, 2), time: num(th.tMax, 1) }
  })
})

const DIRECTIONS: readonly RollDirection[] = ['inward', 'outward']
const direction = computed({
  get: () => settings.value?.rollDirection ?? 'inward',
  set: (d) => {
    if (settings.value) settings.value.rollDirection = d
  },
})

function onInput(target: ExerciseSettings | ExerciseConfig, f: SettingsField, e: Event) {
  writeField(target, f, (e.target as HTMLInputElement).valueAsNumber)
}

async function save() {
  if (!settings.value || errors.value.length) return
  saving.value = true
  try {
    await TherapistService.saveSettings(props.patientId, settings.value)
    isDefault.value = false
    toast.success(t('therapist.settings.saved'))
    emit('saved')
  } catch (e) {
    toast.error(apiErrorMessage(e, t('therapist.settings.saveError')))
  } finally {
    saving.value = false
  }
}

const input =
  'h-11 w-28 rounded-lg border bg-transparent px-3 text-sm text-gray-800 dark:text-white/90'
</script>

<template>
  <p v-if="error" class="text-sm text-error-600 dark:text-error-500" role="alert">
    {{ error }} <button type="button" class="underline" @click="load">{{ t('common.tryAgain') }}</button>
  </p>
  <p v-else-if="!settings" class="text-sm text-gray-600 dark:text-gray-400">{{ t('common.loading') }}</p>
  <form v-else class="space-y-5" novalidate data-testid="settings-form" @submit.prevent="save">
    <p v-if="isDefault" class="rounded-xl bg-gray-100 px-4 py-3 text-sm text-gray-700 dark:bg-gray-800 dark:text-gray-300">
      {{ t('therapist.settings.isDefault') }}
    </p>

    <fieldset class="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
      <legend class="px-1 font-semibold text-gray-800 dark:text-white/90">{{ t('therapist.settings.groups.exercises') }}</legend>
      <div class="grid gap-2 sm:grid-cols-2">
        <label v-for="e in EXERCISE_LIST" :key="e.id" class="flex items-start gap-3 text-sm text-gray-700 dark:text-gray-300">
          <input v-model="settings.exercises" type="checkbox" :value="e.id" class="mt-0.5 h-5 w-5 shrink-0 accent-brand-500" />
          <span>
            {{ e.title }} <span class="text-gray-500 dark:text-gray-400">— {{ e.gameTitle }}</span>
            <span v-if="unavailable.includes(e.id)" class="block text-warning-700 dark:text-warning-400">{{ t('therapist.unavailable') }}</span>
          </span>
        </label>
      </div>
      <p v-if="errorOf('exercises')" class="mt-2 text-sm text-error-600 dark:text-error-500" role="alert">{{ errorOf('exercises') }}</p>
    </fieldset>

    <div class="space-y-3">
      <p class="text-sm text-gray-700 dark:text-gray-300">{{ t('therapist.settings.perExercise') }}</p>
      <div class="flex flex-wrap items-center gap-2 text-sm text-gray-700 dark:text-gray-300" data-testid="settings-exercise">
        <button
          v-for="e in EXERCISE_LIST"
          :key="e.id"
          type="button"
          :aria-pressed="e.id === exercise"
          class="min-h-11 rounded-lg border px-3 py-2"
          :class="e.id === exercise ? 'border-brand-500 text-brand-600 dark:text-brand-400' : 'border-gray-300 dark:border-gray-700'"
          @click="exercise = e.id"
        >
          <span v-if="hasErrors(e.id)" class="text-error-600" :title="t('therapist.settings.hasErrors')">⚠ </span>{{ exerciseTitle(e.id) }}
        </button>
        <button type="button" class="ml-auto text-brand-600 underline disabled:opacity-60 dark:text-brand-400" :disabled="hasErrors(exercise)" @click="applyToAll">
          {{ t('therapist.settings.applyToAll') }}
        </button>
      </div>
    </div>

    <fieldset
      v-if="exercise === 'water'"
      class="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]"
      data-testid="roll-direction"
    >
      <legend class="px-1 font-semibold text-gray-800 dark:text-white/90">{{ t('therapist.settings.direction.title') }}</legend>
      <p class="mb-3 text-sm text-gray-500 dark:text-gray-400">{{ t('therapist.settings.direction.help') }}</p>
      <label v-for="d in DIRECTIONS" :key="d" class="mr-6 inline-flex min-h-11 items-center gap-3 text-sm text-gray-700 dark:text-gray-300">
        <input v-model="direction" type="radio" name="rollDirection" :value="d" class="h-5 w-5 accent-brand-500" />
        {{ t(`therapist.settings.direction.${d}`) }}
      </label>
    </fieldset>

    <fieldset
      v-for="g in groups"
      :key="g.id"
      class="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]"
    >
      <legend class="px-1 font-semibold text-gray-800 dark:text-white/90">{{ t(`therapist.settings.groups.${g.id}`) }}<template v-if="g.target === own">: {{ exerciseTitle(exercise) }}</template></legend>
      <p class="mb-3 text-sm text-gray-500 dark:text-gray-400">{{ t(`therapist.settings.help.${g.id}`) }}</p>
      <div class="grid gap-x-8 gap-y-3 lg:grid-cols-2">
        <div v-for="f in g.fields" :key="f.path">
          <label class="flex items-center justify-between gap-4 text-sm text-gray-700 dark:text-gray-300">
            <span>{{ label(f) }}</span>
            <span class="flex shrink-0 items-center gap-2">
              <input
                type="number"
                :name="f.path"
                :value="readField(g.target, f)"
                :min="f.min"
                :max="f.max"
                :step="f.step"
                :aria-invalid="!!errorOf(f.path)"
                :class="[input, errorOf(f.path) ? 'border-error-500' : 'border-gray-300 dark:border-gray-700']"
                @change="onInput(g.target, f, $event)"
              />
              <span class="w-16">{{ unit(f) }}</span>
            </span>
          </label>
          <p v-if="errorOf(f.path)" class="mt-1 text-right text-sm text-error-600 dark:text-error-500" role="alert">{{ errorOf(f.path) }}</p>
        </div>
      </div>
      <ul v-if="g.id === 'levels' && preview.length" class="mt-4 space-y-1 text-sm text-gray-600 dark:text-gray-400">
        <li v-for="p in preview" :key="p.level">{{ t('therapist.settings.preview', { level: p.level, pct: p.goal, s: p.hold, time: p.time }) }}</li>
      </ul>
    </fieldset>

    <div class="flex flex-wrap gap-3">
      <button
        type="submit"
        :disabled="saving || errors.length > 0"
        class="rounded-lg bg-brand-500 px-5 py-3 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-60"
      >
        {{ t('therapist.settings.save') }}
      </button>
      <button
        type="button"
        class="rounded-lg border border-gray-300 px-5 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-white/5"
        @click="settings = editableSettings(withDefaultSettings({}))"
      >
        {{ t('therapist.settings.reset') }}
      </button>
    </div>
  </form>
</template>
