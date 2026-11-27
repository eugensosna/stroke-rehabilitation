<script setup lang="ts">
// Явна згода у формах (реєстрація, зворотний зв'язок): чекбокс ніколи не позначений за замовчуванням,
// з посиланням на Політику конфіденційності.
import { useId } from 'vue'

const model = defineModel<boolean>({ required: true })

withDefaults(
  defineProps<{
    /** Згода на обробку даних про здоров'я (результати вправ) — ст. 9(2)(a) GDPR */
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
      <span>
        Я ознайомився(-лася) з
        <router-link to="/privacy-policy" target="_blank" class="text-brand-500 underline underline-offset-2"
          >Політикою конфіденційності</router-link
        >
        і погоджуюся на обробку моїх персональних даних<template v-if="healthData">
          , зокрема даних про стан здоров'я (результати вправ і калібрування), для цілей реабілітації</template
        >. Згоду можна відкликати будь-коли, видаливши акаунт у профілі.
      </span>
    </label>
    <p v-if="error" :id="`${id}-error`" class="mt-1 text-sm text-error-500" role="alert">{{ error }}</p>
  </div>
</template>
