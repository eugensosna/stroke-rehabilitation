<script setup lang="ts">
// All calibrations [x_r; x_g] of the patient, newest first, grouped by exercise
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import EmptyState from '@/components/user-profile/EmptyState.vue'
import { rangeKeys } from '@/exercises/calibration'
import { EXERCISE_LIST } from '@/exercises/definitions'
import { toReportUnits } from '@/exercises/report'
import { formatAmplitude, metricLabel, unitOf } from '@/utils/journal'
import { formatDate } from '@/utils/profileFormat'
import type { CalibrationRecord, RangeKey } from '@/types/exercise'

const props = defineProps<{ calibrations: CalibrationRecord[] }>()
const { t } = useI18n()

/** Exercises with a calibrated metric (the pointing and position games have none) */
const exercises = computed(() =>
  EXERCISE_LIST.filter((e) => !e.control || e.control === 'game')
    // the rotation has a column for each hand and direction that has been calibrated
    .map((e) => ({ def: e, metrics: rangeKeys(e).filter((m) => e.kind !== 'roll' || props.calibrations.some((c) => c.ranges[m])) }))
    .filter((e) => e.metrics.length > 0),
)
const rows = computed(() => [...props.calibrations].reverse())
const range = (c: CalibrationRecord, m: RangeKey) => {
  const r = c.ranges[m]
  return r ? `${formatAmplitude(toReportUnits(m, r.xr), unitOf(m))} → ${formatAmplitude(toReportUnits(m, r.xg), unitOf(m))}` : '—'
}
</script>

<template>
  <EmptyState v-if="rows.length === 0" :title="t('therapist.calibrations.empty')" :text="t('therapist.calibrations.emptyText')" />
  <div v-else class="space-y-3">
    <p class="text-sm text-gray-600 dark:text-gray-400">{{ t('therapist.calibrations.help') }}</p>
    <div class="overflow-x-auto rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]">
      <table class="w-full text-left text-sm whitespace-nowrap text-gray-700 dark:text-gray-300" data-testid="calibrations">
        <thead class="text-xs text-gray-500 dark:text-gray-400">
          <tr>
            <th rowspan="2" scope="col" class="px-3 py-2 align-bottom font-medium">{{ t('therapist.calibrations.date') }}</th>
            <th
              v-for="e in exercises"
              :key="e.def.id"
              :colspan="e.metrics.length"
              scope="colgroup"
              class="border-l border-gray-200 px-3 py-2 font-medium whitespace-normal dark:border-gray-800"
            >
              {{ e.def.title }}
            </th>
          </tr>
          <tr>
            <template v-for="e in exercises" :key="e.def.id">
              <th
                v-for="(m, i) in e.metrics"
                :key="m"
                scope="col"
                class="px-3 py-2 font-medium"
                :class="{ 'border-l border-gray-200 dark:border-gray-800': i === 0 }"
              >
                {{ metricLabel(m) }}
              </th>
            </template>
          </tr>
        </thead>
        <tbody>
          <tr v-for="c in rows" :key="c.id" class="border-t border-gray-100 dark:border-gray-800">
            <td class="px-3 py-2.5">
              {{ formatDate(c.createdAt) }}
              <span class="block text-xs text-gray-500 dark:text-gray-400">{{ t(`therapist.calibrations.${c.kind}`) }}</span>
            </td>
            <template v-for="e in exercises" :key="e.def.id">
              <td
                v-for="(m, i) in e.metrics"
                :key="m"
                class="px-3 py-2.5"
                :class="{ 'border-l border-gray-200 dark:border-gray-800': i === 0 }"
              >
                {{ range(c, m) }}
                <span v-if="c.ranges[m]?.unavailable" class="block text-xs text-warning-700 dark:text-warning-400">⚠ {{ t('therapist.calibrations.small') }}</span>
              </td>
            </template>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
