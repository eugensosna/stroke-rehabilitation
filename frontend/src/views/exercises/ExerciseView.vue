<script setup lang="ts">
// Exercise page: loads the settings and calibration, shows the shell with the matching game
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AdminLayout from '@/components/layout/AdminLayout.vue'
import BigButton from '@/components/exercise/BigButton.vue'
import ExerciseShell from '@/components/exercise/ExerciseShell.vue'
import { EXERCISE_LIST, EXERCISES } from '@/exercises/definitions'
import { settingsFor } from '@/services/exercise_service'
import { useExerciseStore } from '@/store/exercise_store'
import type { ExerciseId } from '@/types/exercise'
import type { Finger } from '@/model/config'
import BalloonFlight from './BalloonFlight.vue'
import BalloonPopExercise from './BalloonPopExercise.vue'
import CodeLock from './CodeLock.vue'
import ArkanoidExercise from './ArkanoidExercise.vue'
import Arkade2Exercise from './Arkade2Exercise.vue'
import OppositionSafe from './OppositionSafe.vue'
import PinchGarden from './PinchGarden.vue'
import PianoExercise from './PianoExercise.vue'
import TennisExercise from './TennisExercise.vue'
import HandPicker from '@/components/exercise/HandPicker.vue'
import FruitsExercise from './FruitsExercise.vue'
import WaterExercise from './WaterExercise.vue'
import MelodyPicker from '@/components/exercise/MelodyPicker.vue'

const route = useRoute()
const router = useRouter()
const store = useExerciseStore()
const ready = ref(false)

const id = computed(() => route.params.id as ExerciseId)
const definition = computed(() => EXERCISES[id.value])
const settings = computed(() => settingsFor(store.settings!, id.value))
/** These games play a sound of their own for every repetition */
const ownSounds = computed(() => isPiano.value || ['tennis', 'fruits', 'balloonPop'].includes(id.value))
const isPiano = computed(() => id.value === 'isolatedFinger')

/** Fingers with a sufficient calibration range */
const availableFingers = computed<Finger[]>(() => {
  const def = definition.value
  const ranges = store.ranges
  return (def?.targets ?? []).filter((k) => {
    const r = ranges[def.metric(k)]
    return r && !r.unavailable
  })
})
const available = computed(() => {
  const def = definition.value
  if (!def) return false
  // the shell checks the range of the chosen hand
  if (def.kind === 'roll') return true
  if (def.targets) return availableFingers.value.length > 0
  const r = store.ranges[def.metric(null)]
  return !!r && !r.unavailable
})

onMounted(async () => {
  // only exercises that have a game
  if (!definition.value || !EXERCISE_LIST.includes(definition.value)) {
    void router.replace('/exercises')
    return
  }
  await store.load()
  ready.value = true
})
</script>

<template>
  <AdminLayout>
    <div v-if="!ready" class="p-6 text-2xl text-gray-800 dark:text-gray-200">{{ $t('common.loading') }}</div>

    <div v-else-if="!available" class="max-w-3xl space-y-5 p-2 text-gray-900 dark:text-white">
      <h1 class="text-3xl font-bold">{{ definition.title }}</h1>
      <p class="text-2xl">
        {{ $t('exercise.tooSmall') }}
      </p>
      <div class="flex flex-wrap gap-3">
        <BigButton @click="router.push({ path: '/calibration', query: { exercise: definition.id, next: route.fullPath } })">
          {{ $t('exercise.recalibrate') }}
        </BigButton>
        <BigButton variant="secondary" @click="router.push('/exercises')">{{ $t('exercise.toList') }}</BigButton>
      </div>
    </div>

    <ExerciseShell
      v-else
      :key="definition.id"
      :definition="definition"
      :calibration="store.ranges"
      :default-ranges="store.usesDefaultRanges"
      :settings="settings"
      :start-level="store.startLevel(definition.id)"
      :initial-target="availableFingers[0] ?? definition.defaultTarget"
      :success-sound="!ownSounds"
      :goal-sound="!isPiano"
    >
      <template v-if="isPiano" #intro="{ audio }">
        <MelodyPicker :audio="audio" />
      </template>
      <template v-else-if="definition.playingHand" #intro="{ playing }">
        <HandPicker v-if="playing" :playing="playing" />
      </template>
      <template v-if="definition.playingHand" #result="{ playing }">
        <HandPicker v-if="playing" :playing="playing" />
      </template>
      <template #default="{ exercise, audio, active, hand }">
        <PinchGarden v-if="definition.id === 'pinch'" :exercise="exercise" />
        <OppositionSafe
          v-else-if="definition.id === 'opposition'"
          :exercise="exercise"
          :fingers="availableFingers"
        />
        <CodeLock v-else-if="definition.id === 'keypad'" :exercise="exercise" />
        <BalloonFlight
          v-else-if="definition.id === 'openClose'"
          :exercise="exercise"
          :frequency-hz="settings.targetFrequencyHz"
        />
        <ArkanoidExercise v-else-if="definition.id === 'arkanoid'" :exercise="exercise" />
        <Arkade2Exercise v-else-if="definition.id === 'arkade2'" :exercise="exercise" :sound="audio.enabled.value" />
        <TennisExercise v-else-if="definition.id === 'tennis'" :exercise="exercise" :audio="audio" :hand="hand" />
        <FruitsExercise v-else-if="definition.id === 'fruits'" :exercise="exercise" :audio="audio" />
        <BalloonPopExercise v-else-if="definition.id === 'balloonPop'" :exercise="exercise" :audio="audio" />
        <WaterExercise
          v-else-if="definition.id === 'water'"
          :exercise="exercise"
          :audio="audio"
          :hand="hand"
          :direction="settings.rollDirection ?? 'inward'"
        />
        <PianoExercise
          v-else-if="isPiano"
          :exercise="exercise"
          :audio="audio"
          :fingers="availableFingers"
          :active="active"
        />
      </template>
    </ExerciseShell>
  </AdminLayout>
</template>
