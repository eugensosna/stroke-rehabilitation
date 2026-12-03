import { watch } from 'vue'
import { createRouter, createWebHistory, type RouteMeta } from 'vue-router'
import { i18n, t } from '@/i18n'
import { hasToken } from '@/services/mock_adapter'
import { currentRole, type UserRole } from '@/utils/role'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  scrollBehavior(_to, _from, savedPosition) {
    return savedPosition || { left: 0, top: 0 }
  },
  routes: [
    {
      // landing page for visitors; signed-in users go straight to their exercises
      path: '/',
      name: 'Landing',
      component: () => import('../views/Landing/LandingPage.vue'),
      meta: { titleKey: 'landing.pageTitle' },
      beforeEnter: () => (hasToken() ? { path: '/exercises', replace: true } : true),
    },
    {
      // the same page, always available (also for signed-in users)
      path: '/about',
      name: 'About',
      component: () => import('../views/Landing/LandingPage.vue'),
      meta: { titleKey: 'landing.pageTitle' },
    },
    {
      path: '/exercises',
      name: 'Exercises',
      component: () => import('../views/exercises/ExercisesList.vue'),
      meta: { titleKey: 'nav.exercises' },
    },
    {
      path: '/exercises/:id',
      name: 'Exercise',
      component: () => import('../views/exercises/ExerciseView.vue'),
      // calibration is optional: without it default ranges are used
      meta: { titleKey: 'nav.exercise' },
    },
    {
      path: '/therapist/patients',
      name: 'TherapistPatients',
      component: () => import('../views/therapist/PatientsView.vue'),
      meta: { titleKey: 'therapist.patients.title', roles: ['SPECIALIST'] },
    },
    {
      path: '/therapist/patients/:id(\\d+)',
      name: 'TherapistPatient',
      component: () => import('../views/therapist/PatientView.vue'),
      props: (route) => ({ id: Number(route.params.id) }),
      meta: { titleKey: 'therapist.patient.title', roles: ['SPECIALIST'] },
    },
    {
      // printable report without the menu
      path: '/therapist/patients/:id(\\d+)/report',
      name: 'TherapistReport',
      component: () => import('../views/therapist/ReportView.vue'),
      props: (route) => ({ id: Number(route.params.id) }),
      meta: { titleKey: 'therapist.report.title', roles: ['SPECIALIST'] },
    },
    {
      path: '/admin/users',
      name: 'AdminUsers',
      component: () => import('../views/admin/UsersView.vue'),
      meta: { titleKey: 'admin.users.title', roles: ['ADMIN'] },
    },
    {
      // link from a specialist; the patient signs in first and then decides
      path: '/invite/:code',
      name: 'Invite',
      component: () => import('../views/InviteView.vue'),
      props: true,
      meta: { titleKey: 'therapist.invite.title' },
      beforeEnter: (to) => (hasToken() ? true : { path: '/signin', query: { redirect: to.fullPath } }),
    },
    {
      path: '/calibration',
      name: 'Calibration',
      component: () => import('../views/exercises/CalibrationView.vue'),
      meta: { titleKey: 'nav.calibration' },
    },
    {
      path: '/ecommerce',
      name: 'Ecommerce',
      component: () => import('../views/EcommerceDashboard.vue'),
      meta: {
        title: 'eCommerce Dashboard',
      },
    },
    {
      path: '/calendar',
      name: 'Calendar',
      component: () => import('../views/Others/CalendarPage.vue'),
      meta: {
        title: 'Calendar',
      },
    },
    {
      // :id is optional — old /profile/<id> links lead to the current user's profile
      path: '/profile/:id?',
      name: 'Profile',
      component: () => import('../views/Others/UserProfile.vue'),
      meta: { titleKey: 'nav.profile' },
      props: true,
    },
    {
      path: '/form-elements',
      name: 'Form Elements',
      component: () => import('../views/Forms/FormElements.vue'),
      meta: {
        title: 'Form Elements',
      },
    },
    {
      path: '/basic-tables',
      name: 'Basic Tables',
      component: () => import('../views/Tables/BasicTables.vue'),
      meta: {
        title: 'Basic Tables',
      },
    },
    {
      path: '/line-chart',
      name: 'Line Chart',
      component: () => import('../views/Chart/LineChart/LineChart.vue'),
    },
    {
      path: '/bar-chart',
      name: 'Bar Chart',
      component: () => import('../views/Chart/BarChart/BarChart.vue'),
    },
    {
      path: '/alerts',
      name: 'Alerts',
      component: () => import('../views/UiElements/AlertsPage.vue'),
      meta: {
        title: 'Alerts',
      },
    },
    {
      path: '/avatars',
      name: 'Avatars',
      component: () => import('../views/UiElements/AvatarsPage.vue'),
      meta: {
        title: 'Avatars',
      },
    },
    {
      path: '/badge',
      name: 'Badge',
      component: () => import('../views/UiElements/BadgesPage.vue'),
      meta: {
        title: 'Badge',
      },
    },

    {
      path: '/buttons',
      name: 'Buttons',
      component: () => import('../views/UiElements/ButtonsPage.vue'),
      meta: {
        title: 'Buttons',
      },
    },

    {
      path: '/images',
      name: 'Images',
      component: () => import('../views/UiElements/ImagesPage.vue'),
      meta: {
        title: 'Images',
      },
    },
    {
      path: '/videos',
      name: 'Videos',
      component: () => import('../views/UiElements/VideosPage.vue'),
      meta: {
        title: 'Videos',
      },
    },
    {
      path: '/blank',
      name: 'Blank',
      component: () => import('../views/Pages/BlankPage.vue'),
      meta: {
        title: 'Blank',
      },
    },

    {
      path: '/error-404',
      name: '404 Error',
      component: () => import('../views/Errors/FourZeroFour.vue'),
      meta: { titleKey: 'errors.notFound.pageTitle' },
    },

    {
      path: '/privacy-policy',
      name: 'PrivacyPolicy',
      component: () => import('../views/Legal/PrivacyPolicy.vue'),
      meta: { titleKey: 'legal.privacyPolicy' },
    },
    {
      path: '/cookie-policy',
      name: 'CookiePolicy',
      component: () => import('../views/Legal/CookiePolicy.vue'),
      meta: { titleKey: 'legal.cookiePolicy' },
    },
    {
      path: '/signin',
      name: 'SignIn',
      component: () => import('../views/Auth/SignIn.vue'),
      meta: { titleKey: 'auth.signIn' },
    },
    {
      path: '/signup',
      name: 'SignUp',
      component: () => import('../views/Auth/SignUp.vue'),
      meta: { titleKey: 'auth.signUp' },
    },
    {
      path: '/warship',
      name: 'Warship',
      component: () => import('../views/Warship/WarshipPage.vue'),
      meta: { titleKey: 'warship.pageTitle' },
    },
    {
      path: '/game/arkade',
      name: 'Arkade',
      component: () => import('../views/games/GameArcade1.vue'),
    },
    {
      path: '/game/arkade2',
      name: 'Arkade2',
      component: () => import('../views/games/ArkanoidGame.vue'),
    },
  ],
})

/** Routes (exercises and registration) that browsers with Russian in their language list cannot reach */
const WARSHIP_GUARDED = new Set(['Exercises', 'Exercise', 'Calibration', 'SignUp'])

function browserHasRussian(): boolean {
  if (typeof navigator === 'undefined') return false
  const langs = navigator.languages?.length ? navigator.languages : [navigator.language]
  return langs.some((l) => l?.toLowerCase().split(/[-_]/)[0] === 'ru')
}

router.beforeEach((to) => {
  if (typeof to.name === 'string' && WARSHIP_GUARDED.has(to.name) && browserHasRussian()) {
    return { name: 'Warship', replace: true }
  }
  return true
})

/**
 * Pages of the specialist dashboard are shown only to specialists, and the exercise list of a specialist is
 * the patient list. This is navigation only: access to the data is checked by the server.
 */
router.beforeEach((to) => {
  const role = currentRole()
  if (to.meta.roles) {
    if (!hasToken()) return { path: '/signin', query: { redirect: to.fullPath } }
    if (!role || !to.meta.roles.includes(role)) return { path: '/exercises', replace: true }
  } else if (to.name === 'Exercises' && role === 'SPECIALIST') {
    return { name: 'TherapistPatients', replace: true }
  }
  return true
})

export default router

declare module 'vue-router' {
  interface RouteMeta {
    /** Page title (template demo pages) */
    title?: string
    /** Translation key of the page title */
    titleKey?: string
    /** Roles that may open the page; absent — everyone */
    roles?: UserRole[]
  }
}

/** Tab title in the UI language */
function updateTitle(meta: RouteMeta) {
  const page = meta.titleKey ? t(meta.titleKey) : meta.title
  document.title = page ? `${page} | ${t('app.title')}` : t('app.title')
}

router.afterEach((to) => updateTitle(to.meta))
// the language changed — update the title of the current page
watch(
  () => i18n.global.locale.value,
  () => updateTitle(router.currentRoute.value.meta),
)
