<script setup lang="ts">
// Calibration screen: step-by-step instructions, countdown, recording, step result, summary of available exercises
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AdminLayout from '@/components/layout/AdminLayout.vue'
import BigButton from '@/components/exercise/BigButton.vue'
import ConsentReminder from '@/components/privacy/ConsentReminder.vue'
import CameraThumbnail from '@/components/exercise/CameraThumbnail.vue'
import CameraVisibilitySlider from '@/components/exercise/CameraVisibilitySlider.vue'
import HandDevPanel from '@/components/exercise/HandDevPanel.vue'
import { useCalibration } from '@/composables/useCalibration'
import { useCompactGameView } from '@/composables/useCompactGameView'
import { useHandLandmarks } from '@/composables/useHandLandmarks'
import { usePlacementGuide } from '@/composables/usePlacementGuide'
import { rollSign } from '@/exercises/calibration'
import { EXERCISE_LIST } from '@/exercises/definitions'
import { useExerciseStore } from '@/store/exercise_store'
import { isDemoMode, setDemoIntent } from '@/dev/demoHand'
import type { ExerciseId } from '@/types/exercise'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const images = import.meta.glob('@/assets/calibration/*.svg', { eager: true, query: '?url', import: 'default' }) as Record<
  string,
  string
>
const imageUrl = (name: string) => Object.entries(images).find(([path]) => path.endsWith(`/${name}.svg`))?.[1]

const route = useRoute()
const router = useRouter()
const store = useExerciseStore()

const thumb = ref<InstanceType<typeof CameraThumbnail> | null>(null)
const videoRef = computed(() => thumb.value?.video ?? null)
/** The hand whose rotation is calibrated (from the exercise); null — the one in front of the camera */
const hand = computed(() => (route.query.hand === 'left' || route.query.hand === 'right' ? route.query.hand : null))
const source = useHandLandmarks(videoRef, {
  hand: computed(() => (hand.value ? (hand.value === 'left' ? 'Left' : 'Right') : null)),
})
const placement = usePlacementGuide(source)

// small screens: the camera is behind the semi-transparent instructions, as in the exercises
const { compact, cameraVisibility } = useCompactGameView()
const cardStyle = computed(() => (compact.value ? { '--card-alpha': `${Math.round((1 - cameraVisibility.value) * 100)}%` } : undefined))

const calib = shallowRef<ReturnType<typeof useCalibration> | null>(null)
const started = ref(false)
const saving = ref(false)
const saveError = ref<string | null>(null)
const consentRequired = ref(false)
const kind = ref<'full' | 'short'>('full')
const direction = computed(() => store.settings?.rollDirection ?? 'inward')

const nextPath = computed(() => (typeof route.query.next === 'string' ? route.query.next : null))
const exerciseQuery = computed(() =>
  typeof route.query.exercise === 'string' ? (route.query.exercise as ExerciseId) : null,
)

onMounted(async () => {
  void source.start()
  await store.load()
  kind.value = store.calibration && route.query.full !== '1' ? 'short' : 'full'
  const exercises: ExerciseId[] = exerciseQuery.value ? [exerciseQuery.value] : (store.settings?.exercises ?? [])
  calib.value = useCalibration(source, {
    kind: kind.value,
    exercises,
    previous: store.calibration,
    previousAmplitudes: store.previousAmplitudes(),
    rollDirection: direction.value,
    config: store.settings ? { calibration: { dxMin: store.settings.dxMin, dxMinByMetric: store.settings.dxMinByMetric } } : undefined,
  })
})

onUnmounted(() => calib.value?.dispose())

const c = computed(() => calib.value)
const stepImage = computed(() => {
  const s = c.value?.step.value
  if (!s) return undefined
  if (s.image === 'touch') return imageUrl(`touch-${s.finger}`)
  if (s.image === 'flex') return imageUrl(`flex-${s.finger}`)
  return imageUrl(s.image)
})

const rotating = computed(() => c.value?.step.value.id === 'rotate')
/** The diagram shows a turn to the left of the screen */
const mirrorImage = computed(
  () => rotating.value && rollSign(hand.value ?? 'right', direction.value) === -1,
)

const resultText = computed(() => {
  const r = c.value?.lastResult.value
  if (!r) return ''
  if (r.status === 'ok') return t('calibration.result.ok')
  if (r.status === 'noHand') return t('calibration.result.noHand')
  return t('calibration.result.small')
})

async function finish() {
  const record = c.value?.record.value
  if (!record) return
  saving.value = true
  saveError.value = null
  const result = await store.saveCalibration(record)
  saving.value = false
  consentRequired.value = result === 'consentRequired'
  if (result === 'error') saveError.value = t('calibration.saveError')
  else if (consentRequired.value) saveError.value = t('calibration.saveConsent')
}

// calibration finished — save the result right away
watch(
  () => c.value?.phase.value,
  (phase) => {
    if (phase === 'done') void finish()
  },
)

// log: calibration step events and what to do next
watch(
  () => [c.value?.phase.value, c.value?.index.value] as const,
  ([phase], prev) => {
    const cc = c.value
    if (!cc || !phase || phase === prev?.[0]) return
    const n = t('calibration.stepOf', { n: cc.index.value + 1, total: cc.steps.length })
    if (phase === 'ready' && started.value) placement.add(t('calibration.log.ready', { n, title: cc.step.value.title }))
    else if (phase === 'prep') placement.add(t('calibration.log.prep', { n, title: cc.step.value.title }))
    else if (phase === 'record') placement.add(t('calibration.log.record'))
    else if (phase === 'result') {
      const ok = cc.lastResult.value?.status === 'ok'
      placement.add(ok ? t('calibration.log.stepDone', { n }) : resultText.value, ok ? 'ok' : 'warn')
    } else if (phase === 'done') placement.add(t('calibration.done'), 'ok')
  },
)
watch(started, (v) => {
  if (v) placement.add(t('calibration.log.started'))
})

// dev (?demo=1): a synthetic hand performs the movement of the current step
if (isDemoMode()) {
  watch(
    () => [c.value?.step.value, c.value?.phase.value] as const,
    ([s, phase]) => {
      if (!s) return
      // the turn begins together with the recording
      if (s.image === 'rotate') return setDemoIntent({ kind: 'rotate', k: phase === 'record' ? (direction.value === 'inward' ? 1 : -1) : 0 })
      const kind = { rest: 'rest', openClose: 'open', pinch: 'pinch', touch: 'touch', flex: 'flex' } as const
      setDemoIntent({ kind: kind[s.image], k: s.finger })
    },
    { immediate: true },
  )
}

function goOn() {
  void router.push(nextPath.value ?? '/exercises')
}

function restartFull() {
  void router.replace({ path: '/calibration', query: { ...route.query, full: '1' } }).then(() => router.go(0))
}
</script>

<template>
  <AdminLayout>
    <div :class="['calibration grid gap-5 text-gray-900 lg:grid-cols-[minmax(0,1fr)_340px] dark:text-white', { compact }]" :style="cardStyle">
      <section class="min-w-0 space-y-5">
        <h1 class="text-3xl font-bold">
          {{ kind === 'full' ? t('nav.calibration') : t('calibration.short') }}
        </h1>

        <div v-if="!c" class="calib-card text-2xl">{{ t('common.loading') }}</div>

        <!-- Introduction -->
        <div v-else-if="!started" class="calib-card space-y-5 rounded-2xl border border-gray-300 bg-white p-6 dark:border-gray-700 dark:bg-gray-900">
          <p class="text-2xl leading-snug">
            {{ t('calibration.intro1') }}
          </p>
          <p class="text-2xl leading-snug">
            {{ t('calibration.intro2', { steps: t('units.steps', c.steps.length) }) }}
          </p>
          <p class="text-2xl leading-snug">{{ t('calibration.intro3') }}</p>
          <p v-if="source.error.value" class="text-2xl font-semibold text-red-800 dark:text-red-300" role="alert">
            {{ source.error.value }}
          </p>
          <div class="flex flex-wrap gap-3">
            <BigButton :disabled="!source.running.value" @click="started = true">{{ t('calibration.start') }}</BigButton>
            <BigButton v-if="kind === 'short'" variant="secondary" @click="restartFull">{{ t('calibration.full') }}</BigButton>
          </div>
          <p v-if="source.loading.value" class="text-xl text-gray-700 dark:text-gray-300">{{ t('calibration.cameraStarting') }}</p>
        </div>

        <!-- Summary -->
        <div
          v-else-if="c.phase.value === 'done'"
          class="calib-card calib-summary space-y-5 rounded-2xl border border-gray-300 bg-white p-6 dark:border-gray-700 dark:bg-gray-900"
          data-testid="calibration-summary"
        >
          <h2 class="text-3xl font-bold">{{ t('calibration.done') }}</h2>
          <ul class="space-y-3 text-2xl">
            <li v-for="ex in EXERCISE_LIST" :key="ex.id" class="flex items-center gap-3">
              <span
                :class="[
                  'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xl font-bold text-white',
                  c.available.value.includes(ex.id) ? 'bg-green-700' : 'bg-gray-500',
                ]"
                aria-hidden="true"
              >
                {{ c.available.value.includes(ex.id) ? '✓' : '—' }}
              </span>
              <span>
                <b>{{ ex.title }}</b>:
                {{ c.available.value.includes(ex.id) ? t('calibration.available') : t('calibration.unavailable') }}
              </span>
            </li>
          </ul>
          <p v-if="saveError" class="text-2xl text-red-800 dark:text-red-300" role="alert">{{ saveError }}</p>
          <ConsentReminder v-if="consentRequired" inline @accepted="finish" />
          <div class="flex flex-wrap gap-3">
            <BigButton variant="success" :disabled="saving" @click="goOn">
              {{ nextPath ? t('calibration.startExercise') : t('profile.toExercises') }}
            </BigButton>
          </div>
        </div>

        <!-- Step -->
        <div v-else class="calib-card space-y-5 rounded-2xl border border-gray-300 bg-white p-6 dark:border-gray-700 dark:bg-gray-900">
          <p class="text-xl text-gray-700 dark:text-gray-300">{{ t('calibration.stepOf', { n: c.index.value + 1, total: c.steps.length }) }}</p>
          <h2 class="text-3xl font-bold">{{ c.step.value.title }}</h2>
          <!-- the text of the rotation is long; during its recording only the short cue below is needed -->
          <div class="flex flex-col gap-6" :class="{ 'sm:flex-row sm:items-center': !rotating }">
            <img
              v-if="stepImage"
              :src="stepImage"
              :alt="c.step.value.title"
              class="calib-image w-auto rounded-xl bg-sky-50 p-2"
              :class="[rotating ? 'h-36 self-start' : 'h-56', { '-scale-x-100': mirrorImage }]"
            />
            <p v-if="!rotating || c.phase.value !== 'record'" class="text-2xl leading-snug">{{ c.step.value.instruction }}</p>
          </div>

          <!-- on small screens the same text is right below, under the camera -->
          <p
            v-if="!compact && (c.phase.value === 'prep' || c.phase.value === 'record') && placement.issue.value && placement.issue.value !== 'ok'"
            class="rounded-xl border-2 border-amber-700 bg-amber-50 px-4 py-3 text-2xl font-semibold text-amber-950"
            role="status"
            data-testid="placement-hint"
          >
            {{ placement.text.value }}
          </p>

          <div v-if="c.phase.value === 'prep'" class="flex items-center gap-4" aria-live="assertive">
            <span class="text-2xl">{{ t('calibration.getReady') }}</span>
            <span class="text-7xl font-bold text-blue-800 dark:text-blue-300" data-testid="countdown">{{ c.remaining.value }}</span>
          </div>

          <div v-else-if="c.phase.value === 'record'" class="space-y-3" aria-live="polite">
            <p class="flex items-center gap-3 text-2xl font-semibold text-red-800 dark:text-red-300">
              <span class="inline-block h-5 w-5 animate-pulse rounded-full bg-red-700" aria-hidden="true" />
              {{ t('calibration.recording', { s: c.remaining.value }) }}
            </p>
            <p v-if="rotating" class="text-3xl font-bold" data-testid="rotate-cue">
              {{ t(c.holdStill.value ? 'calibration.rotate.still' : 'calibration.rotate.turn') }}
            </p>
            <div class="h-4 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
              <div class="h-full bg-red-700" :style="{ width: `${c.progress.value * 100}%` }" />
            </div>
          </div>

          <p
            v-else-if="c.phase.value === 'result'"
            :class="[
              'rounded-xl border-2 px-4 py-3 text-2xl font-semibold',
              c.lastResult.value?.status === 'ok'
                ? 'border-green-700 bg-green-50 text-green-900'
                : 'border-amber-700 bg-amber-50 text-amber-950',
            ]"
            role="status"
          >
            {{ resultText }}
          </p>

          <div class="flex flex-wrap gap-3">
            <BigButton v-if="c.phase.value === 'ready'" @click="c.begin()">{{ t('calibration.beginStep') }}</BigButton>
            <template v-if="c.phase.value === 'result'">
              <BigButton :variant="c.lastResult.value?.status === 'ok' ? 'success' : 'primary'" @click="c.next()">
                {{ t('common.next') }}
              </BigButton>
              <BigButton variant="secondary" @click="c.retry()">{{ t('calibration.retry') }}</BigButton>
            </template>
            <BigButton v-if="c.phase.value !== 'result' && c.step.value.id !== 'rest'" variant="secondary" @click="c.skip()">
              {{ t('common.skip') }}
            </BigButton>
          </div>
        </div>
      </section>

      <aside class="flex flex-col gap-4">
        <CameraThumbnail ref="thumb" class="calib-camera" :contain="compact" :frame="source.lastFrame.value" :label="t('exercise.yourHand')" />
        <p
          :class="[
            'calib-placement rounded-xl border-2 px-4 py-3 text-xl font-semibold',
            placement.issue.value === 'ok'
              ? 'border-green-700 bg-green-50 text-green-900'
              : 'border-amber-700 bg-amber-50 text-amber-950',
          ]"
          role="status"
          aria-live="polite"
        >
          {{ placement.issue.value === 'ok' ? `${placement.okText} ✓` : placement.text.value || t('calibration.searchingHand') }}
        </p>
        <section v-if="!compact" class="rounded-xl border border-gray-300 bg-white p-3 dark:border-gray-700 dark:bg-gray-900">
          <h2 class="mb-2 text-lg font-semibold">{{ t('calibration.log.title') }}</h2>
          <ol class="max-h-72 space-y-1 overflow-y-auto text-base" data-testid="calibration-log">
            <li v-for="e in placement.log.value" :key="e.id" class="flex gap-2">
              <span class="shrink-0 text-gray-600 tabular-nums dark:text-gray-400">{{ e.time }}</span>
              <span
                :class="
                  e.kind === 'ok'
                    ? 'text-green-800 dark:text-green-300'
                    : e.kind === 'warn'
                      ? 'text-amber-900 dark:text-amber-300'
                      : 'text-gray-900 dark:text-gray-100'
                "
              >
                {{ e.text }}
              </span>
            </li>
          </ol>
        </section>
        <div class="calib-tools flex flex-col gap-4">
          <template v-if="compact">
            <CameraVisibilitySlider v-model="cameraVisibility" />
            <!-- the menu is covered, so this is the way out -->
            <BigButton variant="secondary" @click="router.push('/exercises')">{{ t('exercise.toList') }}</BigButton>
          </template>
          <HandDevPanel :source="source" />
        </div>
      </aside>
    </div>
  </AdminLayout>
</template>

<style scoped>
/* Small screens: the same full-screen layout as in ExerciseShell, the camera lies behind the instructions */
.calibration.compact {
  --card-bg: #fff;
  position: fixed;
  inset: 0;
  z-index: 100000; /* above the sidebar */
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr) auto auto;
  gap: 8px;
  padding: max(8px, env(safe-area-inset-top)) max(8px, env(safe-area-inset-right))
    max(8px, env(safe-area-inset-bottom)) max(8px, env(safe-area-inset-left));
  background: #f9fafb;
}
.dark .calibration.compact {
  --card-bg: #101828;
  background: #101828;
}
.compact > section,
.compact > aside {
  display: contents;
}
.compact h1 {
  grid-row: 1;
  margin: 0;
  font-size: 1.25rem;
  line-height: 1.2;
}
.compact .calib-card,
.compact .calib-camera {
  grid-row: 2;
  grid-column: 1;
  width: 100%;
  height: 100%;
  min-height: 0;
  margin: 0;
  aspect-ratio: auto;
  border-radius: 14px;
}
.compact .calib-card {
  z-index: 1;
  padding: 16px 24px;
  overflow-y: auto;
  background: color-mix(in srgb, var(--card-bg) var(--card-alpha), transparent);
  /* keeps the text readable when the camera is clearly visible */
  text-shadow:
    0 0 4px var(--card-bg),
    0 0 8px var(--card-bg);
}
.compact .calib-summary {
  background: var(--card-bg);
}
.compact .calib-card button {
  text-shadow: none;
}
.compact .calib-image {
  height: clamp(96px, 22dvh, 224px);
}
.compact .calib-placement {
  grid-row: 3;
  padding-block: 6px;
  text-align: center;
}
.compact .calib-tools {
  grid-row: 4;
  flex-flow: row wrap;
  align-items: center;
  justify-content: center;
  gap: 8px 16px;
}
</style>
