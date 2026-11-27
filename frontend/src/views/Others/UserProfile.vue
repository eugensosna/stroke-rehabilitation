<script setup lang="ts">
// Сторінка «Профіль користувача»: картка профілю з редагуванням, KPI за весь час і графіки за період.
import { computed, onMounted } from 'vue'
import AdminLayout from '@/components/layout/AdminLayout.vue'
import PageBreadcrumb from '@/components/common/PageBreadcrumb.vue'
import ProfileCard from '@/components/user-profile/ProfileCard.vue'
import KpiCards from '@/components/user-profile/KpiCards.vue'
import PeriodTabs from '@/components/user-profile/PeriodTabs.vue'
import AttendanceChart from '@/components/user-profile/AttendanceChart.vue'
import PlayTimeChart from '@/components/user-profile/PlayTimeChart.vue'
import SuccessChart from '@/components/user-profile/SuccessChart.vue'
import EmptyState from '@/components/user-profile/EmptyState.vue'
import PrivacyCard from '@/components/user-profile/PrivacyCard.vue'
import { useProfile } from '@/composables/useProfile'
import { AuthStore } from '@/store/auth_store'
import { useMocks } from '@/services/mock_adapter'

// /profile/:id лишився для старих посилань; сторінка завжди показує поточного користувача
defineProps<{ id?: string }>()

const signedIn = computed(() => useMocks || AuthStore().isAuthenticated)
const {
  profile,
  profileLoading,
  profileError,
  period,
  stats,
  statsLoading,
  statsError,
  saving,
  loadProfile,
  loadStats,
  save,
} = useProfile()

/** Новачок: жодної сесії за весь час */
const isNewcomer = computed(() => stats.value !== null && stats.value.totals.sessions === 0)

onMounted(() => {
  if (signedIn.value) {
    void loadProfile()
    void loadStats()
  }
})
</script>

<template>
  <AdminLayout>
    <PageBreadcrumb page-title="Профіль" />

    <EmptyState
      v-if="!signedIn"
      class="rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]"
      icon="🔒"
      title="Увійдіть, щоб побачити профіль"
      text="Профіль і статистика занять доступні після входу. У гостьовому режимі результати зберігаються лише в цьому браузері."
      action-text="Увійти"
      action-to="/signin?redirect=/profile"
    />

    <div v-else class="space-y-4 sm:space-y-6">
      <!-- KPI за весь час -->
      <EmptyState
        v-if="statsError && !stats"
        class="rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]"
        icon="⚠️"
        title="Не вдалося завантажити статистику"
        :text="statsError"
        action-text="Спробувати ще раз"
        @action="loadStats"
      />
      <KpiCards v-else :totals="stats?.totals ?? null" :loading="statsLoading" />

      <div class="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-3">
        <!-- профіль -->
        <div class="min-w-0 space-y-4 xl:col-span-1">
          <EmptyState
            v-if="profileError && !profile"
            class="rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]"
            icon="⚠️"
            title="Не вдалося завантажити профіль"
            :text="profileError"
            action-text="Спробувати ще раз"
            @action="loadProfile"
          />
          <ProfileCard v-else :profile="profile" :loading="profileLoading" :saving="saving" :save="save" />
          <PrivacyCard v-if="!useMocks" :profile="profile" />

          <div
            v-if="isNewcomer"
            class="rounded-2xl border border-brand-200 bg-brand-50 p-5 text-sm text-brand-700 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-300"
          >
            <p class="font-medium">Ласкаво просимо! 👋</p>
            <p class="mt-1">
              Тут з’являться ваш час занять, серія днів поспіль і успішність. Почніть з калібрування і першої вправи.
            </p>
            <router-link to="/exercises" class="mt-3 inline-block font-medium underline underline-offset-2">
              Перейти до вправ →
            </router-link>
          </div>
        </div>

        <!-- графіки -->
        <div class="min-w-0 space-y-4 sm:space-y-6 xl:col-span-2">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h2 class="text-lg font-semibold text-gray-800 dark:text-white/90">Активність</h2>
            <PeriodTabs v-model="period" :disabled="statsLoading && !stats" />
          </div>
          <p v-if="statsError && stats" class="text-sm text-error-600 dark:text-error-500" role="alert">
            {{ statsError }}
            <button type="button" class="ml-1 underline" @click="loadStats">Спробувати ще раз</button>
          </p>
          <AttendanceChart :stats="stats" :loading="statsLoading" />
          <PlayTimeChart :stats="stats" :loading="statsLoading" />
          <SuccessChart :stats="stats" :loading="statsLoading" />
        </div>
      </div>
    </div>
  </AdminLayout>
</template>
