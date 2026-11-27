---
name: frontend-vue-conventions
description: Use when writing or modifying Vue 3 frontend code — component organization, Pinia stores, axios services, composables, TypeScript types, Tailwind styling, and the build/lint/type-check workflow.
---

# Frontend Vue 3 Conventions

Stack: Vue 3 (`<script setup>` + Composition API), TypeScript, Vite 6,
Tailwind CSS 4, Pinia 4, vue-router 4, axios. Template base: TailAdmin Vue Pro.

## File naming & layout

- Components: `PascalCase.vue` in `src/components/<domain>/` (`ui/`, `layout/`, `forms/`, `charts/`, `icons/`, `profile/`).
- Views (routed pages): `src/views/<Section>/<Name>.vue` (e.g. `views/games/GameArcade1.vue`, `views/Auth/SignIn.vue`).
- Composables/classes: `camelCase.ts` in `src/composables/`.
- API services: `src/services/<name>_service.ts` (snake_case suffix `_service`).
- Stores: `src/store/<name>_store.ts` with Pinia.
- Shared types: `src/types/*.ts` (e.g. `game.ts` has `Point2D`, `MotionResult`, `Brick`, `Paddle`, `Ball`).
- Icons: one component per icon in `src/icons/`, exported via `icons/index.ts`.

## API access rules

- ALWAYS use the shared axios instance from `src/services/api.ts` — never a bare
  `axios.get`. It handles:
  - base URL: `VITE_API_BASE_URL` + `/api`
  - `Authorization: Bearer` header from `sessionStorage.getItem('token')`
  - unwrapping the backend `{ success, message, data }` envelope
  - 401 → token refresh via `AuthStore` → redirect to `/login` on failure
- Add domain calls in `src/services/<domain>_service.ts` importing `api` from `./api`.
- Router: `src/router/index.ts`; guard auth-protected routes (see existing routes).

## State

- Pinia stores in `src/store/` (`auth_store` holds tokens/user in sessionStorage).
- Game state lives in reactive classes (`composables/useGame.ts` `GameArcade`)
  rather than global stores — keep physics out of Pinia.

## Motion games pattern (see also `motion-games` skill)

- Camera/pose input: `@mediapipe/hands`, `@mediapipe/pose`, `@tensorflow-models/pose-detection`.
- Motion metrics: `WristTracker` class records `MotionResult`s (duration, distance,
  speed) with analytics getters (`getAverageSpeed`, `getLongestMotion`, ...).
- Canvas game loop: class in `composables/useGame.ts` with `updatePhysics()` and
  `draw(ctx)`; view in `views/games/`.

## Localization (i18n)

- vue-i18n (Composition API), languages `uk` (source), `en`, `de`; setup in `src/i18n/index.ts`,
  dictionaries in `src/i18n/locales/*.ts`. `en`/`de` are typed as `Messages = typeof uk`, so a missing
  key fails `type-check`; `src/i18n/__tests__/i18n.test.ts` checks keys and message syntax.
- Never hard-code UI text: templates use `$t('key')` / `useI18n().t`, plain TS uses `t` from `@/i18n`.
- Texts in module-level constants (exercise definitions, hints, labels) must be getters
  (`get title() { return t(...) }` or `localizedRecord(keys, prefix)`) so they follow a language switch.
- Canvas scenes store a `Msg` (`msg(key, params)` from `src/games/common.ts`) and translate on draw.
- Dates/numbers: `toLocaleString(localeTag())`, not a fixed `'uk-UA'`.
- Plurals: `'{n} день | {n} дні | {n} днів'` (uk, 3 forms), `'{n} day | {n} days'` (en/de).
- Long legal texts: one component per language in `src/views/Legal/content/`.

## Styling

- Tailwind 4 utility classes in templates; shared primitives in `src/components/ui/`
  (Button, Badge, Alert, Modal, Avatar). Reuse them instead of raw markup.
- Charts: ApexCharts via `vue3-apexcharts`; maps: jsvectormap.

## Code style & verification

- Comments may be Ukrainian — match the file's existing language. UI strings go through i18n (see above).
- Run from `frontend/`:
  - `npm run type-check` (vue-tsc) — MUST pass before finishing
  - `npm run lint` (eslint --fix) and `npm run format` (prettier)
  - `npm run dev` for the dev server (proxy target via `VITE_API_PROXY_TARGET`)
  - `npm run build` (type-check + vite build)
- Path alias `@/` → `src/`.
- Avoid `console.log` in new production code; existing files contain debug logs —
  do not add more.
