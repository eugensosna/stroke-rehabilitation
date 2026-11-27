import './assets/main.css'
// Import Swiper styles
import 'swiper/css'
import 'swiper/css/navigation'
import 'swiper/css/pagination'
import 'jsvectormap/dist/jsvectormap.css'
import 'flatpickr/dist/flatpickr.css'

import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import VueApexCharts from 'vue3-apexcharts'
import { createPinia } from 'pinia'
import { applyConsent } from './services/consent'
const app = createApp(App)

const pinia = createPinia();
app.use(router);

app.use(pinia);

app.use(VueApexCharts)

app.mount('#app')

// необов'язкові трекери вмикаються лише за збереженою згодою користувача
applyConsent()
