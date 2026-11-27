<script setup lang="ts">
// Обгортка юридичних сторінок: читабельна ширина рядка, дата оновлення, посилання між політиками.
import AdminLayout from '@/components/layout/AdminLayout.vue'
import PageBreadcrumb from '@/components/common/PageBreadcrumb.vue'

defineProps<{ title: string; updated: string; version?: string }>()
</script>

<template>
  <AdminLayout>
    <PageBreadcrumb :page-title="title" />
    <article
      class="legal mx-auto max-w-3xl rounded-2xl border border-gray-200 bg-white p-5 text-gray-700 sm:p-8 dark:border-gray-800 dark:bg-white/[0.03] dark:text-gray-300"
    >
      <h1 class="text-2xl font-semibold text-gray-800 dark:text-white/90">{{ title }}</h1>
      <p class="mt-1 text-sm text-gray-500 dark:text-gray-400">
        Редакція від {{ updated }}<template v-if="version"> · версія {{ version }}</template>
      </p>
      <p
        class="mt-4 rounded-lg border border-warning-300 bg-warning-50 p-3 text-sm text-warning-700 dark:border-warning-500/30 dark:bg-warning-500/10 dark:text-warning-400"
      >
        Шаблон. Перед публікацією замініть значення в квадратних дужках (src/config/privacy.ts) і погодьте
        текст із юристом.
      </p>
      <slot />
      <nav class="mt-8 flex flex-wrap gap-4 border-t border-gray-200 pt-4 text-sm dark:border-gray-800">
        <router-link to="/privacy-policy" class="text-brand-500 underline">Політика конфіденційності</router-link>
        <router-link to="/cookie-policy" class="text-brand-500 underline">Політика cookies</router-link>
      </nav>
    </article>
  </AdminLayout>
</template>

<style scoped>
.legal :deep(h2) {
  margin-top: 1.75rem;
  font-size: 1.125rem;
  font-weight: 600;
}
.legal :deep(p),
.legal :deep(ul),
.legal :deep(table) {
  margin-top: 0.75rem;
  font-size: 0.9375rem;
  line-height: 1.6;
}
.legal :deep(ul) {
  list-style: disc;
  padding-left: 1.25rem;
}
.legal :deep(li + li) {
  margin-top: 0.25rem;
}
.legal :deep(table) {
  width: 100%;
  border-collapse: collapse;
  display: block;
  overflow-x: auto;
}
.legal :deep(th),
.legal :deep(td) {
  border: 1px solid rgb(228 231 236 / 1);
  padding: 0.5rem;
  text-align: left;
  vertical-align: top;
}
</style>
