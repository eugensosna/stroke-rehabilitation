<script setup lang="ts">
// Patient exercise list: availability after calibration, last result, navigation to the exercise
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import AdminLayout from '@/components/layout/AdminLayout.vue'
import BigButton from '@/components/exercise/BigButton.vue'
import { EXERCISE_LIST, exerciseMetrics, type ExerciseDefinition } from '@/exercises/definitions'
import { exerciseAvailable } from '@/exercises/calibration'
import { useExerciseStore } from '@/store/exercise_store'
import { settingsFor } from '@/services/exercise_service'
import { localDay } from '@/utils/profileFormat'
import { isGuest } from '@/services/mock_adapter'
import { localeTag } from '@/i18n'

const router = useRouter()
const store = useExerciseStore()

onMounted(() => void store.load())

const assigned = computed(() =>
  EXERCISE_LIST.filter((e) => !store.settings || store.settings.exercises.includes(e.id) || planned(e)),
)

/** Planned and completed series of the exercise today; null — the exercise is not in the plan */
function planned(def: ExerciseDefinition): { done: number; total: number; reps: number; seconds: number } | null {
  const item = store.plan.items.find((i) => i.exerciseId === def.id)
  if (!item || !store.settings) return null
  const done = store.series.filter(
    (s) => s.exerciseId === def.id && new Date(s.startedAt).toLocaleDateString('sv') === localDay(),
  ).length
  const own = settingsFor(store.settings, def.id)
  return { done, total: item.series, reps: own.repetitionsPerSeries, seconds: Math.round(1 / own.targetFrequencyHz) }
}

function status(def: ExerciseDefinition): 'ok' | 'small' {
  const ranges = store.ranges
  if (def.kind === 'roll') return exerciseAvailable(def, ranges) ? 'ok' : 'small'
  return exerciseMetrics(def).some((m) => ranges[m] && !ranges[m]!.unavailable) ? 'ok' : 'small'
}

function last(def: ExerciseDefinition) {
  return store.series.find((s) => s.exerciseId === def.id) ?? null
}

const guest = isGuest()
const date = (iso: string) => new Date(iso).toLocaleDateString(localeTag(), { day: 'numeric', month: 'long' })
</script>

<template>
  <AdminLayout>
    <div class="space-y-6 text-gray-900 dark:text-white">
      <div class="flex flex-wrap items-center gap-4">
        <h1 class="text-3xl font-bold">{{ $t('nav.exercises') }}</h1>
        <BigButton class="ml-auto" variant="secondary" @click="router.push('/calibration')">{{ $t('nav.calibration') }}</BigButton>
      </div>

      <div
        v-if="guest"
        class="flex flex-wrap items-center gap-4 rounded-2xl border-2 border-blue-700 bg-blue-50 px-5 py-4 text-blue-950"
        data-testid="guest-notice"
      >
        <p class="min-w-0 flex-1 text-xl leading-snug">
          <b>{{ $t('exercises.guest.title') }}</b> {{ $t('exercises.guest.text') }}
        </p>
        <div class="flex flex-wrap gap-3">
          <BigButton variant="secondary" @click="router.push('/signin?redirect=/exercises')">{{ $t('auth.signIn') }}</BigButton>
          <BigButton variant="secondary" @click="router.push('/signup')">{{ $t('auth.signUp') }}</BigButton>
        </div>
      </div>

      <p v-if="store.loading" class="text-2xl">{{ $t('common.loading') }}</p>
      <p v-if="store.loadError" class="text-2xl text-red-800 dark:text-red-300" role="alert">{{ store.loadError }}</p>
      <p v-if="!store.loading && store.usesDefaultRanges" class="rounded-xl bg-gray-100 px-5 py-4 text-xl text-gray-900 dark:bg-gray-800 dark:text-gray-100">
        {{ $t('exercises.defaultRanges') }}
      </p>

      <ul class="grid gap-5 md:grid-cols-2">
        <li
          v-for="ex in assigned"
          :key="ex.id"
          class="flex flex-col gap-3 rounded-2xl border border-gray-300 bg-white p-6 dark:border-gray-700 dark:bg-gray-900"
        >
          <h2 class="text-3xl font-bold">{{ ex.gameTitle }}</h2>
          <p class="text-xl font-semibold text-gray-700 dark:text-gray-300">{{ ex.title }}</p>
          <p class="text-2xl leading-snug">{{ ex.instruction }}</p>
          <p
            v-if="planned(ex)"
            class="rounded-xl bg-blue-50 px-4 py-3 text-xl text-blue-950 dark:bg-blue-950 dark:text-blue-100"
            data-testid="plan-today"
          >
            <b>{{ $t('exercises.plan.today', { n: Math.min(planned(ex)!.done, planned(ex)!.total), total: planned(ex)!.total }) }}</b>
            <span v-if="planned(ex)!.done >= planned(ex)!.total"> ✓ {{ $t('exercises.plan.done') }}</span>
            <span v-else-if="ex.untilCleared" class="block">{{ $t('exercises.plan.untilCleared') }}</span>
            <span v-else class="block">{{ $t('exercises.plan.details', { n: planned(ex)!.reps, s: planned(ex)!.seconds }) }}</span>
          </p>
          <p v-if="last(ex)" class="text-xl text-gray-800 dark:text-gray-200">
            {{
              $t('exercises.lastTime', {
                date: date(last(ex)!.startedAt),
                successes: last(ex)!.successes,
                attempts: last(ex)!.attempts,
                level: last(ex)!.endLevel,
              })
            }}
          </p>
          <p v-if="status(ex) === 'small'" class="text-xl text-amber-900 dark:text-amber-300">
            {{ $t('exercises.tooSmall') }}
          </p>
          <div class="mt-auto pt-2">
            <BigButton :disabled="status(ex) === 'small'" @click="router.push(`/exercises/${ex.id}`)">{{ $t('common.start') }}</BigButton>
          </div>
        </li>
      </ul>
    </div>
  </AdminLayout>
</template>
