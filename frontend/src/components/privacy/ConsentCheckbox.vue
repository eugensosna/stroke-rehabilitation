<script setup lang="ts">
// Explicit consent in forms (registration, feedback): the checkbox is never ticked by default,
// with a link to the Privacy Policy.
import { useId } from 'vue'

const model = defineModel<boolean>({ required: true })

withDefaults(
  defineProps<{
    /** Consent to processing health data (exercise results) — GDPR Art. 9(2)(a) */
    healthData?: boolean
    error?: string | null
  }>(),
  { healthData: false, error: null },
)

const id = useId()
</script>

<template>
  <div>
    <label :for="id" class="flex cursor-pointer select-none items-start gap-3 text-sm text-gray-600 dark:text-gray-400">
      <input
        :id="id"
        v-model="model"
        type="checkbox"
        required
        :aria-invalid="!!error"
        :aria-describedby="error ? `${id}-error` : undefined"
        class="mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded-md accent-brand-500"
        data-testid="privacy-consent"
      />
      <i18n-t keypath="privacy.consent.text" tag="span" scope="global">
        <template #link>
          <router-link to="/privacy-policy" target="_blank" class="text-brand-500 underline underline-offset-2">{{
            $t('privacy.consent.policyLink')
          }}</router-link>
        </template>
        <template #health>{{ healthData ? $t('privacy.consent.health') : '' }}</template>
      </i18n-t>
    </label>
    <p v-if="error" :id="`${id}-error`" class="mt-1 text-sm text-error-500" role="alert">{{ error }}</p>
  </div>
</template>
