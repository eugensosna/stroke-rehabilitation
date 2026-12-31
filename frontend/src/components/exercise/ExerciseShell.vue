<script setup lang="ts">
/**
 * Common shell of a game exercise: game canvas (slot), camera thumbnail with skeleton,
 * hints, series progress, points, level, sound, pause, result screen.
 */
import { computed, onMounted, onUnmounted, ref, watchEffect } from 'vue'
import { useRouter } from 'vue-router'
import AutoStartPrompt from './AutoStartPrompt.vue'
import BigButton from './BigButton.vue'
import CameraThumbnail from './CameraThumbnail.vue'
import CameraVisibilitySlider from './CameraVisibilitySlider.vue'
import ConsentReminder from '@/components/privacy/ConsentReminder.vue'
import HandDevPanel from './HandDevPanel.vue'
import { useExercise } from '@/composables/useExercise'
import { useCompactGameView } from '@/composables/useCompactGameView'
import { useExerciseAudio } from '@/composables/useExerciseAudio'
import { REPLAY_COUNTDOWN_S, START_COUNTDOWN_S, useHandCountdown } from '@/composables/useHandCountdown'
import { useHandLandmarks } from '@/composables/useHandLandmarks'
import { usePlayingHand } from '@/composables/usePlayingHand'
import { FINGER_NAMES, type ExerciseDefinition } from '@/exercises/definitions'
import type { Finger } from '@/model/config'
import { useExerciseStore } from '@/store/exercise_store'
import { isDemoMode, setDemoIntent } from '@/dev/demoHand'
import { rollKey } from '@/exercises/calibration'
import type { CalibrationRanges, ExerciseSettings } from '@/types/exercise'
import { localeTag } from '@/i18n'

const props = withDefaults(
  defineProps<{
    definition: ExerciseDefinition
    calibration: CalibrationRanges
    settings: ExerciseSettings
    startLevel: number
    initialTarget?: Finger | null
    /** Play the standard success sound (the piano plays its own notes) */
    successSound?: boolean
    /** Play the standard goal-reached sound (the piano plays the key's note instead) */
    goalSound?: boolean
    /** No calibration yet — default ranges are used */
    defaultRanges?: boolean
  }>(),
  { initialTarget: undefined, successSound: true, goalSound: true, defaultRanges: false },
)

const router = useRouter()
const store = useExerciseStore()
const thumb = ref<InstanceType<typeof CameraThumbnail> | null>(null)
const videoRef = computed(() => thumb.value?.video ?? null)

/** Choice of the hand for the games played with a set one */
const playing = props.definition.playingHand ? usePlayingHand(props.definition.playingHand) : null
const source = useHandLandmarks(
  videoRef,
  playing
    ? { hand: playing.handedness, handSwitchFrames: props.definition.playingHand?.switchFrames }
    : { hands: props.definition.hands },
)
if (playing) onUnmounted(source.onFrame(playing.handleFrame))
/** The rotation is calibrated for each hand and direction; null — another exercise or the hand is not known yet */
const rollState = computed(() => {
  const hand = playing?.hand.value
  if (props.definition.kind !== 'roll' || !hand) return null
  const range = props.calibration[rollKey(hand, props.settings.rollDirection ?? 'inward')]
  return !range ? 'missing' : range.unavailable ? 'small' : 'ok'
})
/** The game would run on default ranges */
const onDefaults = computed(() => (props.definition.kind === 'roll' ? rollState.value === 'missing' : props.defaultRanges))
function calibrate() {
  const { id } = props.definition
  const hand = rollState.value ? { hand: playing!.hand.value } : {}
  void router.push({ path: '/calibration', query: { exercise: id, next: `/exercises/${id}`, ...hand } })
}
/** The game knows which hand it is played with, and the hand can play it */
const handReady = computed(() => (!playing || playing.hand.value !== null) && rollState.value !== 'small')
/** Only the other hand is in the frame */
const wrongHand = computed(() =>
  playing?.otherOnly.value ? (playing.hand.value === 'right' ? 'hints.showRight' : 'hints.showLeft') : null,
)
const exercise = useExercise(props.definition, props.calibration, props.settings, source, {
  startLevel: props.startLevel,
  target: props.initialTarget,
})
const audio = useExerciseAudio()

type Screen = 'intro' | 'playing' | 'result'
const screen = ref<Screen>('intro')

exercise.on('goalReached', () => {
  if (props.goalSound) audio.goal()
})
exercise.on('success', () => {
  if (props.successSound) audio.success()
})
const saving = ref(false)
async function saveSeries() {
  saving.value = true
  try {
    const saved = await exercise.save()
    if (saved) store.addSeries(saved)
  } finally {
    saving.value = false
  }
}
exercise.on('seriesComplete', () => {
  autoCancelled.value = false
  screen.value = 'result'
  playing?.unlock()
  void saveSeries()
})

onMounted(() => {
  void source.start()
})

// dev (?demo=1): a synthetic hand performs the movement of the current exercise
if (isDemoMode()) {
  watchEffect(() => {
    const k = exercise.target.value ?? undefined
    const kind = {
      pinch: 'pinch',
      opposition: 'touch',
      keypad: 'point',
      openClose: 'open',
      isolatedFinger: 'flex',
      arkanoid: 'sweep',
      arkade2: 'sweep',
      tennis: 'lift',
      fruits: 'slash',
      balloonPop: 'reach',
      water: 'rotate',
    } as const
    const id = props.definition.id
    // the rotation has a direction instead of a finger
    setDemoIntent({ kind: kind[id], k: id === 'water' ? (props.settings.rollDirection === 'outward' ? -1 : 1) : k })
  })
}

/** The hand stays the same until the end of the series */
function lockHand() {
  if (!playing) return
  playing.lock()
  exercise.setPlayingHand(playing.hand.value)
}

function begin() {
  lockHand()
  screen.value = 'playing'
  exercise.start()
}

function again() {
  lockHand()
  screen.value = 'playing'
  exercise.restart()
}

// Hands-free start and replay: the countdown runs while the hand is visible.
// A new series discards the finished one, so replay waits until the results are saved.
const autoCancelled = ref(false)
const unsaved = computed(() => screen.value === 'result' && exercise.saveStatus.value?.type === 'error')
const autoOffered = computed(() => screen.value !== 'playing' && source.running.value && !saving.value)
const autoActive = computed(() => autoOffered.value && !autoCancelled.value && !unsaved.value && handReady.value)
const countdown = useHandCountdown(source, {
  active: autoActive,
  seconds: () => (screen.value === 'intro' ? START_COUNTDOWN_S : REPLAY_COUNTDOWN_S),
  onComplete: () => (screen.value === 'intro' ? begin() : again()),
})

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && autoActive.value) autoCancelled.value = true
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))

// the tip of the target finger or the pointing finger is highlighted; with both hands — the tips of the needles
const highlight = computed(() => {
  if (props.definition.hands === 'both') return [8]
  const k = exercise.feedback.value.pointer?.finger ?? exercise.target.value
  return k ? [4 * k] : []
})
const report = computed(() => (screen.value === 'result' ? exercise.report() : null))
const fmt = (v: number | null | undefined, digits = 0) =>
  v === null || v === undefined
    ? '—'
    : v.toLocaleString(localeTag(), { minimumFractionDigits: digits, maximumFractionDigits: digits })
const statusClass = computed(() => {
  const t = exercise.saveStatus.value?.type
  return t === 'success'
    ? 'border-green-700 bg-green-50 text-green-900'
    : t === 'error'
      ? 'border-red-700 bg-red-50 text-red-900'
      : 'border-blue-700 bg-blue-50 text-blue-900'
})
/** Progress of the series: bricks of the field or repetitions */
const progress = computed(() =>
  props.definition.untilCleared
    ? { label: 'exercise.bricks', x: exercise.field.value?.cleared ?? 0, y: exercise.field.value?.total ?? 1 }
    : { label: 'exercise.repetitions', x: exercise.repetitions.value, y: exercise.total.value },
)
const cleared = computed(() => !!props.definition.untilCleared && progress.value.x >= progress.value.y)
const paused = computed(() => screen.value === 'playing' && exercise.state.value === 'Paused')

// small screens: the camera is behind the game; outside of the game itself only the camera is visible under the text
const { compact, cameraVisibility } = useCompactGameView()
const gameOpacity = computed(() => {
  if (!compact.value) return 1
  return screen.value === 'intro' || paused.value ? 0 : 1 - cameraVisibility.value
})
</script>

<template>
  <div :class="['exercise-shell grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]', { compact }]">
    <section class="flex min-w-0 flex-col gap-4">
      <header class="shell-header flex flex-wrap items-center gap-x-6 gap-y-2 text-gray-900 dark:text-white">
        <h1 class="text-3xl font-bold">
          {{ definition.gameTitle }}
          <span class="block text-xl font-medium text-gray-700 dark:text-gray-300">{{ definition.title }}</span>
        </h1>
        <dl class="ml-auto flex flex-wrap gap-x-6 gap-y-1 text-2xl" aria-live="polite">
          <div>
            <dt class="mr-1 inline text-gray-700 dark:text-gray-300">{{ $t(progress.label) }}:</dt>
            <dd class="inline font-bold" data-testid="progress">{{ $t('common.xOfY', { x: progress.x, y: progress.y }) }}</dd>
          </div>
          <div>
            <dt class="mr-1 inline text-gray-700 dark:text-gray-300">{{ $t('exercise.points') }}:</dt>
            <dd class="inline font-bold">{{ exercise.score.value }}</dd>
          </div>
          <div>
            <dt class="mr-1 inline text-gray-700 dark:text-gray-300">{{ $t('exercise.level') }}:</dt>
            <dd class="inline font-bold">{{ exercise.level.value }}</dd>
          </div>
        </dl>
      </header>

      <div
        class="shell-progress h-3 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700"
        role="progressbar"
        :aria-valuenow="progress.x"
        :aria-valuemax="progress.y"
        :aria-label="$t('exercise.progressLabel')"
      >
        <div
          class="h-full bg-green-700 transition-all"
          :style="{ width: `${(100 * progress.x) / progress.y}%` }"
        />
      </div>

      <!-- above the panel and not inside it: on small screens the panel content is scrolled -->
      <AutoStartPrompt
        v-if="autoOffered"
        class="shell-prompt"
        :kind="screen === 'result' ? 'replay' : 'start'"
        :remaining="countdown.remaining.value"
        :cancelled="autoCancelled"
        :unsaved="unsaved"
        @cancel="autoCancelled = true"
      />

      <div class="game-area relative overflow-hidden rounded-2xl border border-gray-300 bg-white dark:border-gray-700">
        <div class="game-layer" :style="{ opacity: gameOpacity }">
          <slot :exercise="exercise" :audio="audio" :active="screen === 'playing'" :hand="playing?.hand.value ?? null" />
        </div>

        <!-- Hint -->
        <div
          v-if="screen === 'playing' && exercise.hint.value && !paused"
          class="absolute inset-x-4 top-4 rounded-xl bg-amber-100 px-5 py-3 text-center text-2xl font-semibold text-amber-950 shadow"
          role="status"
          data-testid="hint"
        >
          {{ wrongHand && exercise.hint.value.id === 'handLost' ? $t(wrongHand) : exercise.hint.value.text }}
        </div>

        <!-- Pause: hand lost -->
        <div
          v-if="paused"
          class="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center"
          :class="compact ? 'bg-white/70 dark:bg-gray-900/70' : 'bg-white/90 dark:bg-gray-900/90'"
          role="alert"
        >
          <p class="text-4xl font-bold text-gray-900 dark:text-white">{{ $t('exercise.pause') }}</p>
          <p class="max-w-xl text-2xl text-gray-800 dark:text-gray-200">
            {{ $t(wrongHand ?? 'exercise.pauseText') }}
          </p>
        </div>

        <!-- Series start -->
        <div
          v-if="screen === 'intro'"
          class="absolute inset-0 flex flex-col items-center [justify-content:safe_center] gap-5 overflow-y-auto p-6 text-center"
          :class="compact ? 'bg-white/75 dark:bg-gray-900/75' : 'bg-white/95 dark:bg-gray-900/95'"
        >
          <p class="max-w-2xl text-2xl leading-snug text-gray-900 dark:text-white">{{ definition.instruction }}</p>
          <!-- exercise-specific options before the start (e.g. the piano melody) -->
          <!-- choosing an option starts the countdown over -->
          <div class="contents" @pointerdown="countdown.reset" @change="countdown.reset">
            <slot name="intro" :audio="audio" :playing="playing" />
          </div>
          <p v-if="exercise.target.value" class="text-2xl text-gray-800 dark:text-gray-200">
            {{ $t('exercise.finger') }}: <b>{{ FINGER_NAMES[exercise.target.value] }}</b>
          </p>
          <p v-if="onDefaults" class="max-w-2xl text-xl text-gray-700 dark:text-gray-300" data-testid="default-ranges">
            {{ $t(rollState ? 'exercise.rollMissing' : 'exercise.defaultRanges') }}
          </p>
          <p v-if="rollState === 'small'" class="max-w-2xl text-2xl text-gray-900 dark:text-white" role="alert">{{ $t('exercise.rollSmall') }}</p>
          <p v-if="source.loading.value" class="text-2xl text-gray-700 dark:text-gray-300">
            {{ $t('exercise.loadingModel') }}
          </p>
          <p v-if="source.error.value" class="text-2xl font-semibold text-red-800 dark:text-red-300" role="alert">
            {{ source.error.value }}
          </p>
          <div class="flex flex-wrap justify-center gap-3">
            <!-- fallback for starting without the countdown -->
            <BigButton :disabled="!source.running.value || !handReady" @click="begin">{{ $t('common.start') }}</BigButton>
            <BigButton v-if="source.error.value && !source.running.value" variant="secondary" @click="source.start()">
              {{ $t('common.tryAgain') }}
            </BigButton>
            <BigButton
              v-if="onDefaults || rollState === 'small'"
              variant="secondary"
              @click="calibrate"
            >
              {{ $t('nav.calibration') }}
            </BigButton>
          </div>
        </div>

        <!-- Series result -->
        <div
          v-if="screen === 'result' && report"
          class="absolute inset-0 overflow-y-auto bg-white p-6 text-gray-900 dark:bg-gray-900 dark:text-white"
          data-testid="result"
        >
          <h2 class="mb-4 text-3xl font-bold">
            {{
              report.endReason === 'bomb'
                ? $t('exercise.result.bomb', { n: report.successes })
                : $t(cleared ? 'exercise.result.cleared' : 'exercise.result.title')
            }}
          </h2>
          <dl class="grid gap-x-8 gap-y-2 text-2xl sm:grid-cols-2">
            <div><dt class="inline">{{ $t('exercise.result.successful') }}:</dt> <dd class="inline font-bold">{{ $t('common.xOfY', { x: report.successes, y: report.attempts }) }}</dd></div>
            <div><dt class="inline">{{ $t('exercise.points') }}:</dt> <dd class="inline font-bold">{{ exercise.score.value }}</dd></div>
            <div><dt class="inline">{{ $t('exercise.level') }}:</dt> <dd class="inline font-bold">{{ report.startLevel }} → {{ report.endLevel }}</dd></div>
            <div>
              <dt class="mr-1 inline">{{ $t('exercise.result.pace') }}:</dt>
              <dd class="inline font-bold">{{ report.frequencyHz ? $t('exercise.result.perMinute', { n: fmt(report.frequencyHz * 60) }) : '—' }}</dd>
            </div>
            <div v-if="report.meanIsolation !== null">
              <dt class="inline">{{ $t('exercise.result.isolation') }}:</dt> <dd class="inline font-bold">{{ fmt(report.meanIsolation * 100) }} %</dd>
            </div>
            <div><dt class="inline">{{ $t('exercise.result.duration') }}:</dt> <dd class="inline font-bold">{{ $t('units.min', { n: fmt(report.activeDurationMin, 1) }) }}</dd></div>
          </dl>
          <p v-if="exercise.saveStatus.value" :class="['mt-5 rounded-xl border-2 px-4 py-3 text-2xl', statusClass]" role="status">
            {{ exercise.saveStatus.value.text }}
          </p>
          <!-- options for the next series; choosing one starts the countdown over -->
          <div v-if="$slots.result" class="mt-6" @pointerdown="countdown.reset">
            <slot name="result" :playing="playing" />
            <p v-if="rollState === 'small'" class="mt-3 text-center text-2xl" role="alert">{{ $t('exercise.rollSmall') }}</p>
          </div>
          <div class="mt-6 flex flex-wrap gap-3">
            <BigButton variant="success" :disabled="!handReady" @click="again">{{ $t('exercise.result.again') }}</BigButton>
            <BigButton v-if="exercise.saveStatus.value?.type === 'error' && !exercise.consentRequired.value" variant="secondary" @click="saveSeries">
              {{ $t('exercise.result.saveAgain') }}
            </BigButton>
            <BigButton variant="secondary" @click="router.push('/exercises')">{{ $t('exercise.toList') }}</BigButton>
          </div>
        </div>
      </div>
      <!-- below the panel and not inside it: there the button would be hidden under the scroll -->
      <ConsentReminder v-if="screen === 'result' && exercise.consentRequired.value" inline class="shell-consent mt-5" @accepted="saveSeries" />
    </section>

    <aside class="flex flex-col gap-4">
      <CameraThumbnail ref="thumb" class="shell-camera" :contain="compact" :frame="source.lastFrame.value" :highlight="highlight" :label="$t('exercise.yourHand')" />
      <div class="shell-tools flex flex-col gap-4">
        <CameraVisibilitySlider v-if="compact" v-model="cameraVisibility" />
        <BigButton variant="secondary" :aria-pressed="audio.enabled.value" @click="audio.enabled.value = !audio.enabled.value">
          {{ audio.enabled.value ? $t('exercise.soundOn') : $t('exercise.soundOff') }}
        </BigButton>
        <BigButton v-if="screen === 'playing'" variant="secondary" @click="exercise.finish()">{{ $t('exercise.finish') }}</BigButton>
        <BigButton v-if="screen !== 'playing'" variant="secondary" @click="router.push('/exercises')">{{ $t('exercise.toList') }}</BigButton>
        <HandDevPanel :source="source" />
      </div>
    </aside>

  </div>
</template>

<style scoped>
.game-area {
  aspect-ratio: 16 / 10;
  min-height: 320px;
}
.game-layer {
  position: absolute;
  inset: 0;
}

/*
 * Small screens: the exercise takes the whole screen and the game gets all the height left by the bars, in
 * portrait and in landscape. The camera shares the grid cell with the game and lies behind it. Only CSS moves
 * the <video>: re-creating it would interrupt the hand recognition.
 */
.exercise-shell.compact {
  position: fixed;
  inset: 0;
  z-index: 100000; /* above the sidebar */
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto auto auto minmax(0, 1fr) auto auto;
  gap: 8px;
  padding: max(8px, env(safe-area-inset-top)) max(8px, env(safe-area-inset-right))
    max(8px, env(safe-area-inset-bottom)) max(8px, env(safe-area-inset-left));
  background: #f9fafb;
}
.dark .exercise-shell.compact {
  background: #101828;
}
.compact > section,
.compact > aside {
  display: contents;
}
.compact .shell-header {
  grid-row: 1;
}
.compact .shell-header h1 {
  font-size: 1.25rem;
  line-height: 1.2;
}
.compact .shell-header h1 span {
  font-size: 1rem;
}
.compact .shell-header dl {
  font-size: 1.125rem;
}
.compact .shell-progress {
  grid-row: 2;
  height: 6px;
}
.compact .shell-prompt {
  grid-row: 3;
  padding-block: 6px;
}
.compact .game-area,
.compact .shell-camera {
  grid-row: 4;
  grid-column: 1;
  width: 100%;
  height: 100%;
  min-height: 0;
  aspect-ratio: auto;
  border-radius: 14px;
}
.compact .game-area {
  z-index: 1;
  background: transparent;
}
.compact .shell-consent {
  grid-row: 5;
  margin: 0;
  max-height: 40dvh;
  overflow-y: auto;
}
.compact .shell-tools {
  grid-row: 6;
  flex-flow: row wrap;
  align-items: center;
  justify-content: center;
  gap: 8px 16px;
}
</style>
