<script setup lang="ts">
/**
 * Public landing page: what the project is, whom it helps and how to start.
 * Shown at "/" to visitors who are not signed in (signed-in users are redirected to the exercises)
 * and always available at "/about".
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import LanguageSwitcher from '@/components/common/LanguageSwitcher.vue'
import ThemeToggler from '@/components/common/ThemeToggler.vue'
import { EXERCISE_LIST } from '@/exercises/definitions'
import { hasToken } from '@/services/mock_adapter'
import { useConsent } from '@/services/consent'
import type { ExerciseId } from '@/types/exercise'

const { t } = useI18n()
const { openPreferences } = useConsent()

/** Signed-in users see "Open the app" instead of the sign-in buttons */
const signedIn = hasToken()

const GAME_ICONS: Record<ExerciseId, string> = {
  pinch: '🌱',
  opposition: '👌',
  keypad: '🔐',
  openClose: '🎈',
  arkanoid: '🧱',
  arkade2: '🎁',
  tennis: '🎾',
  fruits: '🍉',
  balloonPop: '📌',
  water: '🥛',
  isolatedFinger: '🎹',
}
const games = computed(() => EXERCISE_LIST.map((e) => ({ id: e.id, icon: GAME_ICONS[e.id], game: e.gameTitle, movement: e.title })))

const FEATURES = [
  { id: 'webcam', icon: '📷' },
  { id: 'privacy', icon: '🔒' },
  { id: 'adaptive', icon: '🎯' },
  { id: 'progress', icon: '📈' },
] as const

const AUDIENCE = [
  { id: 'patients', icon: '🧑‍🦽' },
  { id: 'therapists', icon: '🩺' },
  { id: 'families', icon: '🏠' },
] as const

const STEPS = ['s1', 's2', 's3'] as const

const btnPrimary =
  'inline-flex items-center justify-center rounded-lg bg-brand-500 px-5 py-3 text-base font-semibold text-white shadow-theme-xs transition hover:bg-brand-600 focus:outline-hidden focus:ring-3 focus:ring-brand-500/30'
const btnSecondary =
  'inline-flex items-center justify-center rounded-lg border border-gray-300 bg-white px-5 py-3 text-base font-semibold text-gray-800 transition hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90 dark:hover:bg-white/5'
</script>

<template>
  <div class="min-h-screen bg-white text-gray-800 dark:bg-gray-900 dark:text-white/90">
    <!-- header -->
    <header
      class="sticky top-0 z-50 border-b border-gray-200 bg-white/90 backdrop-blur dark:border-gray-800 dark:bg-gray-900/90"
    >
      <div class="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
        <router-link to="/about" class="flex items-center gap-2" :aria-label="t('app.title')">
          <img src="/images/logo/logo-icon.svg" alt="" width="32" height="32" />
          <span class="text-lg font-semibold">{{ t('app.title') }}</span>
        </router-link>
        <div class="ml-auto flex flex-wrap items-center gap-2">
          <LanguageSwitcher />
          <ThemeToggler />
          <template v-if="signedIn">
            <router-link to="/exercises" :class="btnPrimary" class="!px-4 !py-2.5 !text-sm">{{
              t('landing.openApp')
            }}</router-link>
          </template>
          <template v-else>
            <router-link to="/signin" :class="btnSecondary" class="!px-4 !py-2.5 !text-sm">{{ t('auth.signIn') }}</router-link>
            <router-link to="/signup" :class="btnPrimary" class="!hidden !px-4 !py-2.5 !text-sm sm:!inline-flex">{{
              t('landing.getStarted')
            }}</router-link>
          </template>
        </div>
      </div>
    </header>

    <main>
      <!-- hero -->
      <section class="bg-gradient-to-b from-brand-50 to-white dark:from-brand-500/10 dark:to-gray-900">
        <div class="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 sm:px-6 md:py-20 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <p class="mb-4 inline-block rounded-full bg-brand-100 px-3 py-1 text-sm font-medium text-brand-600 dark:bg-brand-500/20 dark:text-brand-400">
              {{ t('landing.hero.badge') }}
            </p>
            <h1 class="text-3xl font-bold leading-tight sm:text-4xl lg:text-5xl">{{ t('landing.hero.title') }}</h1>
            <p class="mt-5 text-lg leading-relaxed text-gray-600 dark:text-gray-300">{{ t('landing.hero.subtitle') }}</p>
            <div class="mt-8 flex flex-wrap gap-3">
              <router-link v-if="signedIn" to="/exercises" :class="btnPrimary">{{ t('landing.openApp') }}</router-link>
              <template v-else>
                <router-link to="/signup" :class="btnPrimary" data-testid="landing-get-started">{{
                  t('landing.getStarted')
                }}</router-link>
                <router-link to="/signin" :class="btnSecondary">{{ t('auth.signIn') }}</router-link>
              </template>
            </div>
            <p v-if="!signedIn" class="mt-4 text-sm text-gray-500 dark:text-gray-400">
              <router-link to="/exercises" class="font-medium text-brand-500 underline underline-offset-2">{{
                t('auth.tryAsGuest')
              }}</router-link>
              · {{ t('landing.hero.note') }}
            </p>
          </div>

          <!-- the games as cards; keyboard and screen reader users have the same links in the list below -->
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-hidden="true">
            <router-link
              v-for="(g, i) in games"
              :key="g.id"
              :to="`/exercises/${g.id}`"
              tabindex="-1"
              class="flex flex-col items-center justify-center rounded-2xl border border-gray-200 bg-white p-4 text-center shadow-theme-sm transition hover:border-brand-300 hover:shadow-theme-md dark:border-gray-800 dark:bg-white/[0.03] dark:hover:border-brand-500/50"
              :class="i % 2 === 0 ? 'sm:translate-y-3' : ''"
            >
              <span class="text-4xl">{{ g.icon }}</span>
              <span class="mt-2 text-sm font-semibold">{{ g.game }}</span>
            </router-link>
          </div>
        </div>
      </section>

      <!-- problem & solution -->
      <section class="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <h2 class="text-2xl font-bold sm:text-3xl">{{ t('landing.about.title') }}</h2>
        <div class="mt-8 grid gap-6 md:grid-cols-2">
          <div class="rounded-2xl border border-gray-200 p-6 dark:border-gray-800">
            <h3 class="text-lg font-semibold">{{ t('landing.about.problemTitle') }}</h3>
            <p class="mt-3 leading-relaxed text-gray-600 dark:text-gray-300">{{ t('landing.about.problemText') }}</p>
          </div>
          <div class="rounded-2xl border border-brand-200 bg-brand-50 p-6 dark:border-brand-500/30 dark:bg-brand-500/10">
            <h3 class="text-lg font-semibold">{{ t('landing.about.solutionTitle') }}</h3>
            <p class="mt-3 leading-relaxed text-gray-700 dark:text-gray-300">{{ t('landing.about.solutionText') }}</p>
          </div>
        </div>
      </section>

      <!-- features -->
      <section class="bg-gray-50 dark:bg-white/[0.02]">
        <div class="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <h2 class="text-2xl font-bold sm:text-3xl">{{ t('landing.features.title') }}</h2>
          <div class="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <article
              v-for="f in FEATURES"
              :key="f.id"
              class="rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-gray-900"
            >
              <div class="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-50 text-2xl dark:bg-brand-500/15" aria-hidden="true">
                {{ f.icon }}
              </div>
              <h3 class="text-lg font-semibold">{{ t(`landing.features.${f.id}.title`) }}</h3>
              <p class="mt-2 text-sm leading-relaxed text-gray-600 dark:text-gray-400">{{ t(`landing.features.${f.id}.text`) }}</p>
            </article>
          </div>
        </div>
      </section>

      <!-- games -->
      <section class="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <h2 class="text-2xl font-bold sm:text-3xl">{{ t('landing.games.title') }}</h2>
        <p class="mt-2 text-gray-600 dark:text-gray-300">{{ t('landing.games.subtitle') }} <template v-if="!signedIn">{{ t('landing.games.guest') }}</template></p>
        <ul class="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <li v-for="g in games" :key="g.id">
            <!-- works without an account: a guest's results stay in the browser -->
            <router-link
              :to="`/exercises/${g.id}`"
              class="flex h-full items-center gap-4 rounded-2xl border border-gray-200 p-4 transition hover:border-brand-300 hover:bg-brand-50 focus:outline-hidden focus-visible:ring-3 focus-visible:ring-brand-500/50 dark:border-gray-800 dark:hover:border-brand-500/50 dark:hover:bg-brand-500/10"
              data-testid="landing-game"
            >
              <span class="text-3xl" aria-hidden="true">{{ g.icon }}</span>
              <span class="min-w-0 flex-1">
                <span class="block font-semibold">{{ g.game }}</span>
                <span class="block text-sm text-gray-600 dark:text-gray-400">{{ g.movement }}</span>
              </span>
              <span class="shrink-0 text-sm font-semibold text-brand-500 dark:text-brand-400">{{ t('landing.games.play') }} →</span>
            </router-link>
          </li>
        </ul>
      </section>

      <!-- how it works -->
      <section class="bg-gray-50 dark:bg-white/[0.02]">
        <div class="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <h2 class="text-2xl font-bold sm:text-3xl">{{ t('landing.steps.title') }}</h2>
          <ol class="mt-8 grid gap-5 md:grid-cols-3">
            <li v-for="(s, i) in STEPS" :key="s" class="rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-gray-900">
              <span class="flex h-10 w-10 items-center justify-center rounded-full bg-brand-500 text-lg font-bold text-white" aria-hidden="true">
                {{ i + 1 }}
              </span>
              <h3 class="mt-4 text-lg font-semibold">{{ t(`landing.steps.${s}.title`) }}</h3>
              <p class="mt-2 text-sm leading-relaxed text-gray-600 dark:text-gray-400">{{ t(`landing.steps.${s}.text`) }}</p>
            </li>
          </ol>
        </div>
      </section>

      <!-- audience -->
      <section class="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <h2 class="text-2xl font-bold sm:text-3xl">{{ t('landing.audience.title') }}</h2>
        <div class="mt-8 grid gap-5 md:grid-cols-3">
          <div v-for="a in AUDIENCE" :key="a.id" class="flex gap-4">
            <span class="text-3xl" aria-hidden="true">{{ a.icon }}</span>
            <div>
              <h3 class="font-semibold">{{ t(`landing.audience.${a.id}.title`) }}</h3>
              <p class="mt-1 text-sm leading-relaxed text-gray-600 dark:text-gray-400">{{ t(`landing.audience.${a.id}.text`) }}</p>
            </div>
          </div>
        </div>
      </section>

      <!-- final call to action -->
      <section class="px-4 pb-14 sm:px-6">
        <div class="mx-auto max-w-6xl rounded-3xl bg-brand-950 px-6 py-10 text-center text-white sm:px-10">
          <h2 class="text-2xl font-bold sm:text-3xl">{{ t('landing.cta.title') }}</h2>
          <p class="mx-auto mt-3 max-w-2xl text-white/80">{{ t('landing.cta.text') }}</p>
          <div class="mt-6 flex flex-wrap justify-center gap-3">
            <router-link v-if="signedIn" to="/exercises" :class="btnPrimary">{{ t('landing.openApp') }}</router-link>
            <template v-else>
              <router-link to="/signup" :class="btnPrimary">{{ t('landing.getStarted') }}</router-link>
              <router-link to="/exercises" :class="btnSecondary">{{ t('auth.tryAsGuest') }}</router-link>
            </template>
          </div>
        </div>
      </section>
    </main>

    <footer class="border-t border-gray-200 dark:border-gray-800">
      <div class="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-sm text-gray-500 sm:px-6 dark:text-gray-400">
        <p>{{ t('landing.footer.disclaimer') }}</p>
        <nav class="flex flex-wrap gap-x-4 gap-y-1">
          <router-link to="/privacy-policy" class="hover:text-gray-700 dark:hover:text-gray-300">{{ t('legal.privacyPolicy') }}</router-link>
          <router-link to="/cookie-policy" class="hover:text-gray-700 dark:hover:text-gray-300">{{ t('legal.cookiePolicy') }}</router-link>
          <button type="button" class="hover:text-gray-700 dark:hover:text-gray-300" @click="openPreferences">
            {{ t('legal.cookieSettings') }}
          </button>
          <span>{{ t('landing.footer.license') }}</span>
        </nav>
      </div>
    </footer>
  </div>
</template>
