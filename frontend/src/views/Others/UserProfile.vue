<script setup lang="ts">
// "User profile" page: profile card with editing, all-time KPIs and charts for a period.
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
import TherapistAccessCard from '@/components/user-profile/TherapistAccessCard.vue'
import PasswordCard from '@/components/user-profile/PasswordCard.vue'
import PrivacyCard from '@/components/user-profile/PrivacyCard.vue'
import DonationProofCard from '@/components/user-profile/DonationProofCard.vue'
import { useProfile } from '@/composables/useProfile'
import { AuthStore } from '@/store/auth_store'
import { useMocks } from '@/services/mock_adapter'

// /profile/:id is kept for old links; the page always shows the current user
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

/** Newcomer: no sessions at all */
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
    <PageBreadcrumb :page-title="$t('nav.profile')" />

    <EmptyState
      v-if="!signedIn"
      class="rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]"
      icon="🔒"
      :title="$t('profile.signInTitle')"
      :text="$t('profile.signInText')"
      :action-text="$t('auth.signIn')"
      action-to="/signin?redirect=/profile"
    />

    <div v-else class="space-y-4 sm:space-y-6">
      <!-- all-time KPIs -->
      <EmptyState
        v-if="statsError && !stats"
        class="rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]"
        icon="⚠️"
        :title="$t('profile.errors.loadStats')"
        :text="statsError"
        :action-text="$t('common.tryAgain')"
        @action="loadStats"
      />
      <KpiCards v-else :totals="stats?.totals ?? null" :loading="statsLoading" />

      <div class="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-3">
        <!-- profile -->
        <div class="min-w-0 space-y-4 xl:col-span-1">
          <EmptyState
            v-if="profileError && !profile"
            class="rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]"
            icon="⚠️"
            :title="$t('profile.errors.load')"
            :text="profileError"
            :action-text="$t('common.tryAgain')"
            @action="loadProfile"
          />
          <ProfileCard v-else :profile="profile" :loading="profileLoading" :saving="saving" :save="save" />
          <TherapistAccessCard v-if="!useMocks && profile && profile.role !== 'SPECIALIST'" />
          <PasswordCard
            v-if="!useMocks && profile"
            :email="profile.email"
            :has-password="profile.hasPassword"
            @created="profile.hasPassword = true"
          />
          <DonationProofCard v-if="!useMocks && profile" />
          <PrivacyCard v-if="!useMocks" :profile="profile" />

          <div
            v-if="isNewcomer"
            class="rounded-2xl border border-brand-200 bg-brand-50 p-5 text-sm text-brand-700 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-300"
          >
            <p class="font-medium">{{ $t('profile.welcome.title') }} 👋</p>
            <p class="mt-1">
              {{ $t('profile.welcome.text') }}
            </p>
            <router-link to="/exercises" class="mt-3 inline-block font-medium underline underline-offset-2">
              {{ $t('profile.welcome.link') }} →
            </router-link>
          </div>
        </div>

        <!-- charts -->
        <div class="min-w-0 space-y-4 sm:space-y-6 xl:col-span-2">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h2 class="text-lg font-semibold text-gray-800 dark:text-white/90">{{ $t('profile.activity') }}</h2>
            <PeriodTabs v-model="period" :disabled="statsLoading && !stats" />
          </div>
          <p v-if="statsError && stats" class="text-sm text-error-600 dark:text-error-500" role="alert">
            {{ statsError }}
            <button type="button" class="ml-1 underline" @click="loadStats">{{ $t('common.tryAgain') }}</button>
          </p>
          <AttendanceChart :stats="stats" :loading="statsLoading" />
          <PlayTimeChart :stats="stats" :loading="statsLoading" />
          <SuccessChart :stats="stats" :loading="statsLoading" />
        </div>
      </div>
    </div>
  </AdminLayout>
</template>
