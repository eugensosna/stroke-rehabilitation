<script setup lang="ts">
// Режим редагування профілю: аватар, ім'я, нікнейм, про себе. Відправляє лише змінені поля.
import { computed, reactive, ref } from 'vue'
import AvatarPicker from './AvatarPicker.vue'
import { BIO_MAX, NAME_MAX, validateProfileForm, type ProfileFormErrors } from '@/utils/profileValidation'
import type { ProfileUpdate, UserProfile } from '@/types/profile'

const props = defineProps<{ profile: UserProfile; saving: boolean }>()
const emit = defineEmits<{ save: [update: ProfileUpdate]; cancel: [] }>()

const form = reactive({
  name: props.profile.name ?? '',
  fullName: props.profile.fullName ?? '',
  bio: props.profile.bio ?? '',
  avatar: props.profile.avatar ?? '',
})
const touched = ref(false)
const errors = computed<ProfileFormErrors>(() => (touched.value ? validateProfileForm(form) : {}))

const changes = computed<ProfileUpdate>(() => {
  const u: ProfileUpdate = {}
  if (form.name.trim() !== (props.profile.name ?? '')) u.name = form.name.trim()
  if (form.fullName.trim() !== props.profile.fullName) u.fullName = form.fullName.trim()
  if (form.bio.trim() !== (props.profile.bio ?? '')) u.bio = form.bio.trim()
  if (form.avatar !== (props.profile.avatar ?? '')) u.avatar = form.avatar
  return u
})
const dirty = computed(() => Object.keys(changes.value).length > 0)

function submit() {
  touched.value = true
  if (Object.keys(validateProfileForm(form)).length > 0) return
  emit('save', changes.value)
}

const inputClass =
  'h-11 w-full rounded-lg border bg-transparent px-4 py-2.5 text-sm text-gray-800 shadow-theme-xs placeholder:text-gray-400 focus:outline-hidden focus:ring-3 dark:bg-gray-900 dark:text-white/90 dark:placeholder:text-white/30'
const fieldClass = (err?: string) =>
  err
    ? 'border-error-500 focus:border-error-500 focus:ring-error-500/10'
    : 'border-gray-300 focus:border-brand-300 focus:ring-brand-500/10 dark:border-gray-700 dark:focus:border-brand-800'
</script>

<template>
  <form class="space-y-6" novalidate @submit.prevent="submit">
    <AvatarPicker v-model="form.avatar" :name="form.fullName" :disabled="saving" />

    <div class="grid grid-cols-1 gap-5 @lg:grid-cols-2">
      <div>
        <label for="profile-fullname" class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-400">
          {{ $t('profile.form.fullName') }}<span class="text-error-500">*</span>
        </label>
        <input
          id="profile-fullname"
          v-model="form.fullName"
          :class="[inputClass, fieldClass(errors.fullName)]"
          :aria-invalid="!!errors.fullName"
          aria-describedby="profile-fullname-error"
          autocomplete="name"
          :disabled="saving"
          @blur="touched = true"
        />
        <p v-if="errors.fullName" id="profile-fullname-error" class="mt-1.5 text-xs text-error-500">{{ errors.fullName }}</p>
      </div>
      <div>
        <label for="profile-name" class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-400">
          {{ $t('profile.form.nickname') }}<span class="text-error-500">*</span>
        </label>
        <div class="relative">
          <span class="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm text-gray-400">@</span>
          <input
            id="profile-name"
            v-model="form.name"
            :class="[inputClass, fieldClass(errors.name)]"
            class="pl-8"
            :maxlength="NAME_MAX + 10"
            :aria-invalid="!!errors.name"
            aria-describedby="profile-name-hint"
            autocomplete="nickname"
            :disabled="saving"
            @blur="touched = true"
          />
        </div>
        <p v-if="errors.name" id="profile-name-hint" class="mt-1.5 text-xs text-error-500">{{ errors.name }}</p>
        <p v-else id="profile-name-hint" class="mt-1.5 text-xs text-gray-500 dark:text-gray-400">
          {{ $t('profile.form.nicknameHint', { max: NAME_MAX }) }}
        </p>
      </div>
    </div>

    <div>
      <label for="profile-bio" class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-400">{{ $t('profile.form.bio') }}</label>
      <textarea
        id="profile-bio"
        v-model="form.bio"
        rows="4"
        :class="[inputClass, fieldClass(errors.bio)]"
        class="h-auto resize-y"
        :placeholder="$t('profile.form.bioPlaceholder')"
        :aria-invalid="!!errors.bio"
        aria-describedby="profile-bio-counter"
        :disabled="saving"
      />
      <div class="mt-1.5 flex justify-between gap-2 text-xs">
        <span class="text-error-500">{{ errors.bio }}</span>
        <span
          id="profile-bio-counter"
          :class="form.bio.trim().length > BIO_MAX ? 'text-error-500' : 'text-gray-500 dark:text-gray-400'"
          >{{ form.bio.trim().length }} / {{ BIO_MAX }}</span
        >
      </div>
    </div>

    <div class="flex flex-col-reverse gap-3 @sm:flex-row @sm:justify-end">
      <button
        type="button"
        class="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-white/5"
        :disabled="saving"
        @click="emit('cancel')"
      >
        {{ $t('common.cancel') }}
      </button>
      <button
        type="submit"
        class="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-500 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-60"
        :disabled="saving || !dirty"
      >
        <span v-if="saving" class="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" aria-hidden="true" />
        {{ saving ? $t('common.saving') : $t('common.saveChanges') }}
      </button>
    </div>
  </form>
</template>
