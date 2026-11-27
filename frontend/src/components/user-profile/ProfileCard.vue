<script setup lang="ts">
// Картка профілю: режим перегляду (аватар, ім'я, нікнейм, дата реєстрації, про себе, статус)
// і режим редагування
import { ref } from 'vue'
import UserAvatar from './UserAvatar.vue'
import ProfileEditForm from './ProfileEditForm.vue'
import SkeletonBlock from './SkeletonBlock.vue'
import { formatDate, formatPlayTime } from '@/utils/profileFormat'
import type { ProfileUpdate, UserProfile } from '@/types/profile'
import { useI18n } from 'vue-i18n'

const { t, te } = useI18n()
/** Назва рівня мовою інтерфейсу; невідомий рівень — назва із сервера */
const rankTitle = (level: number, fallback: string) => (te(`profile.rank.titles.${level}`) ? t(`profile.rank.titles.${level}`) : fallback)

const props = defineProps<{
  profile: UserProfile | null
  loading: boolean
  saving: boolean
  save: (update: ProfileUpdate) => Promise<boolean>
}>()

const editing = ref(false)

async function onSave(update: ProfileUpdate) {
  if (await props.save(update)) editing.value = false
}
</script>

<template>
  <!-- розкладка залежить від ширини картки (container queries), а не вікна: у вузькій колонці — стовпчиком -->
  <section class="@container rounded-2xl border border-gray-200 bg-white p-5 sm:p-6 dark:border-gray-800 dark:bg-white/[0.03]">
    <!-- skeleton -->
    <div v-if="loading && !profile" class="flex flex-col items-center gap-4 @md:flex-row @md:items-start" aria-busy="true">
      <SkeletonBlock class="h-24 w-24" rounded="rounded-full" />
      <div class="w-full flex-1 space-y-3">
        <SkeletonBlock class="mx-auto h-6 w-48 @md:mx-0" />
        <SkeletonBlock class="mx-auto h-4 w-32 @md:mx-0" />
        <SkeletonBlock class="h-12 w-full" />
      </div>
    </div>

    <template v-else-if="profile">
      <div v-if="editing">
        <h3 class="mb-5 text-lg font-semibold text-gray-800 dark:text-white/90">{{ t('profile.card.editTitle') }}</h3>
        <ProfileEditForm :profile="profile" :saving="saving" @save="onSave" @cancel="editing = false" />
      </div>

      <div v-else class="flex flex-col items-center gap-5 text-center @md:flex-row @md:items-start @md:text-left">
        <UserAvatar :avatar="profile.avatar" :name="profile.fullName" :size="96" />
        <div class="min-w-0 flex-1">
          <div class="flex flex-col items-center gap-3 @md:flex-row @md:items-start @md:justify-between">
            <div class="min-w-0">
              <h2 class="break-words text-xl font-semibold text-gray-800 dark:text-white/90">{{ profile.fullName }}</h2>
              <p class="text-sm text-gray-500 dark:text-gray-400">
                <span v-if="profile.name">@{{ profile.name }} · </span>{{ t('profile.card.memberSince', { date: formatDate(profile.registeredAt) }) }}
              </p>
            </div>
            <button
              type="button"
              class="inline-flex shrink-0 items-center gap-2 rounded-full border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-white/5"
              @click="editing = true"
            >
              ✎ {{ t('profile.card.edit') }}
            </button>
          </div>

          <p v-if="profile.bio" class="mt-3 whitespace-pre-line break-words text-sm text-gray-700 dark:text-gray-300">
            {{ profile.bio }}
          </p>
          <button
            v-else
            type="button"
            class="mt-3 text-sm text-brand-500 hover:text-brand-600 dark:text-brand-400"
            @click="editing = true"
          >
            + {{ t('profile.card.addBio') }}
          </button>

          <!-- статус і прогрес до наступного рівня -->
          <div class="mt-4 rounded-xl bg-gray-50 p-3 text-left dark:bg-white/[0.03]">
            <div class="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span class="font-medium text-gray-800 dark:text-white/90">
                {{ t('profile.rank.level', { level: profile.rank.level }) }} · {{ rankTitle(profile.rank.level, profile.rank.title) }}
              </span>
              <span class="text-gray-500 dark:text-gray-400">
                <template v-if="profile.rank.nextLevelMin !== null">
                  {{ t('profile.rank.toNext', { time: formatPlayTime(Math.ceil(profile.rank.nextLevelMin - profile.rank.playTimeMin)) }) }}
                </template>
                <template v-else>{{ t('profile.rank.max') }}</template>
              </span>
            </div>
            <div
              class="mt-2 h-2 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-800"
              role="progressbar"
              :aria-valuenow="profile.rank.progressPct"
              aria-valuemin="0"
              aria-valuemax="100"
              :aria-label="t('profile.rank.progress', { pct: profile.rank.progressPct })"
            >
              <div class="h-full rounded-full bg-brand-500 transition-[width]" :style="{ width: `${profile.rank.progressPct}%` }" />
            </div>
          </div>
        </div>
      </div>
    </template>
  </section>
</template>
