<template>
  <div
    class="flex min-h-screen flex-col items-center justify-center gap-6 bg-slate-900 px-4 py-10 text-center"
  >
    <h1 class="text-2xl font-bold text-white sm:text-4xl">{{ $t('warship.title') }}</h1>

    <a
      :href="DONATE_URL"
      target="_blank"
      rel="noopener noreferrer"
      class="block w-full max-w-3xl overflow-hidden rounded-2xl shadow-2xl ring-1 ring-white/10 transition hover:scale-[1.01] hover:ring-yellow-400"
    >
      <svg
        viewBox="0 0 800 500"
        role="img"
        :aria-label="$t('warship.imageAlt')"
        class="block h-auto w-full"
      >
        <defs>
          <linearGradient id="ws-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#0057b7" />
            <stop offset="1" stop-color="#5b8fd6" />
          </linearGradient>
          <linearGradient id="ws-sea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#1b2a3a" />
            <stop offset="1" stop-color="#05090f" />
          </linearGradient>
          <radialGradient id="ws-fire" cx="0.5" cy="0.6" r="0.5">
            <stop offset="0" stop-color="#ffd700" />
            <stop offset="0.5" stop-color="#ff7a00" />
            <stop offset="1" stop-color="#ff3b00" stop-opacity="0" />
          </radialGradient>
        </defs>

        <!-- sky -->
        <rect width="800" height="300" fill="url(#ws-sky)" />
        <circle cx="660" cy="90" r="45" fill="#ffd700" opacity="0.9" />

        <!-- smoke -->
        <g fill="#2b2b2b" opacity="0.75">
          <circle class="ws-smoke" cx="360" cy="150" r="30" />
          <circle class="ws-smoke" cx="390" cy="110" r="40" style="animation-delay: -1s" />
          <circle class="ws-smoke" cx="430" cy="70" r="50" style="animation-delay: -2s" />
          <circle class="ws-smoke" cx="480" cy="40" r="55" style="animation-delay: -3s" />
        </g>

        <!-- ship, tilted and sinking bow-first -->
        <g class="ws-ship">
          <g transform="rotate(-22 400 300)">
            <!-- hull -->
            <path
              d="M170 280 L630 280 L590 340 L210 340 Z"
              fill="#4a5058"
              stroke="#2c3036"
              stroke-width="3"
            />
            <rect x="170" y="276" width="460" height="8" fill="#7a1f1f" />
            <!-- superstructure -->
            <rect
              x="300"
              y="230"
              width="170"
              height="50"
              fill="#6b727b"
              stroke="#2c3036"
              stroke-width="2"
            />
            <rect
              x="340"
              y="190"
              width="90"
              height="40"
              fill="#7d858e"
              stroke="#2c3036"
              stroke-width="2"
            />
            <rect x="350" y="200" width="14" height="10" fill="#1b2a3a" />
            <rect x="372" y="200" width="14" height="10" fill="#1b2a3a" />
            <rect x="394" y="200" width="14" height="10" fill="#1b2a3a" />
            <!-- mast and antennas -->
            <rect x="382" y="130" width="6" height="60" fill="#3a3f45" />
            <rect x="362" y="145" width="46" height="4" fill="#3a3f45" />
            <!-- funnel -->
            <rect x="440" y="200" width="26" height="30" fill="#3a3f45" />
            <!-- missile tubes -->
            <rect x="220" y="262" width="60" height="14" rx="3" fill="#555c64" />
            <rect x="490" y="262" width="60" height="14" rx="3" fill="#555c64" />
            <!-- gun -->
            <rect x="560" y="258" width="30" height="18" rx="4" fill="#555c64" />
            <rect x="588" y="264" width="40" height="5" fill="#3a3f45" />
            <!-- hole -->
            <path d="M250 300 l15 -10 l10 14 l14 -8 l-4 18 l-30 4 Z" fill="#111" />
          </g>
          <!-- fire on deck -->
          <ellipse class="ws-fire" cx="370" cy="220" rx="70" ry="50" fill="url(#ws-fire)" />
          <ellipse
            class="ws-fire"
            cx="300"
            cy="270"
            rx="45"
            ry="35"
            fill="url(#ws-fire)"
            style="animation-delay: -0.4s"
          />
        </g>

        <!-- Black Sea -->
        <rect y="300" width="800" height="200" fill="url(#ws-sea)" />
        <g class="ws-waves" fill="none" stroke="#3d5670" stroke-width="3" stroke-linecap="round">
          <path
            d="M0 312 q25 -10 50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0"
          />
          <path
            d="M-25 345 q25 -10 50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0"
            opacity="0.6"
          />
          <path
            d="M0 390 q25 -10 50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0"
            opacity="0.35"
          />
        </g>
        <!-- bubbles -->
        <g fill="#8fb3d9" opacity="0.6">
          <circle class="ws-bubble" cx="220" cy="420" r="5" />
          <circle class="ws-bubble" cx="260" cy="450" r="4" style="animation-delay: -1.2s" />
          <circle class="ws-bubble" cx="200" cy="470" r="3" style="animation-delay: -2.1s" />
        </g>
      </svg>
    </a>

    <p class="text-lg text-yellow-300">{{ $t('warship.hint') }}</p>

    <!-- a signed-in user can attach the donation receipt and then play without this page -->
    <router-link v-if="signedIn" to="/profile" class="text-base font-medium text-white underline underline-offset-4 hover:text-yellow-300">
      {{ $t('warship.proofLink') }}
    </router-link>
  </div>
</template>

<script setup lang="ts">
import { hasToken, useMocks } from '@/services/mock_adapter'

const signedIn = !useMocks && hasToken()

/** Official donation page of the 3rd Separate Assault Brigade (ex-Azov). */
const DONATE_URL = 'https://ab3.support/donate/';
</script>

<style scoped>
.ws-ship {
  animation: ws-sink 6s ease-in-out infinite alternate;
  transform-origin: 400px 300px;
}
.ws-fire {
  animation: ws-flicker 0.8s ease-in-out infinite alternate;
  transform-box: fill-box;
  transform-origin: center;
}
.ws-smoke {
  animation: ws-drift 4s ease-in-out infinite alternate;
}
.ws-waves {
  animation: ws-wave 3s linear infinite;
}
.ws-bubble {
  animation: ws-rise 3s ease-in infinite;
}
@keyframes ws-sink {
  from {
    transform: translateY(0) rotate(0deg);
  }
  to {
    transform: translateY(40px) rotate(-4deg);
  }
}
@keyframes ws-flicker {
  from {
    transform: scale(0.9);
    opacity: 0.75;
  }
  to {
    transform: scale(1.1);
    opacity: 1;
  }
}
@keyframes ws-drift {
  to {
    transform: translate(15px, -10px);
  }
}
@keyframes ws-wave {
  to {
    transform: translateX(-100px);
  }
}
@keyframes ws-rise {
  from {
    transform: translateY(0);
    opacity: 0.7;
  }
  to {
    transform: translateY(-120px);
    opacity: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .ws-ship,
  .ws-fire,
  .ws-smoke,
  .ws-waves,
  .ws-bubble {
    animation: none;
  }
}
</style>
