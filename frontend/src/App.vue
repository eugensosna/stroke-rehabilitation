<template>
  <ThemeProvider>
    <SidebarProvider>
      <RouterView />
      <ToastHost />
      <CookieBanner />
    </SidebarProvider>
  </ThemeProvider>
</template>

<script setup lang="ts">
import ThemeProvider from './components/layout/ThemeProvider.vue'
import SidebarProvider from './components/layout/SidebarProvider.vue'
import ToastHost from './components/common/ToastHost.vue'
import CookieBanner from './components/privacy/CookieBanner.vue'
</script>
