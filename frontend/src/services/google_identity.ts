// Google Identity Services (GIS): the "Sign in with Google" button that returns an ID token (credential).
// The Client ID comes from the backend (GET /api/auth/google/config, GOOGLE_CLIENT_ID variable),
// so the built frontend does not depend on the environment. VITE_GOOGLE_CLIENT_ID, if set,
// takes priority (handy for local development).

import { api } from './api'
import { currentLocale } from '@/i18n'

interface GoogleCredentialResponse {
  credential: string
}

interface GoogleAccountsId {
  initialize(config: {
    client_id: string
    callback: (response: GoogleCredentialResponse) => void
    ux_mode?: 'popup' | 'redirect'
  }): void
  renderButton(parent: HTMLElement, options: Record<string, unknown>): void
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleAccountsId } }
  }
}

const GIS_SRC = 'https://accounts.google.com/gsi/client'

function buildTimeClientId(): string | null {
  const id = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined
  // an unreplaced __VITE_...__ placeholder is treated as "not set"
  if (!id || id.startsWith('__')) return null
  return id
}

let clientIdRequest: Promise<string | null> | null = null

export function googleClientId(): Promise<string | null> {
  const fromBuild = buildTimeClientId()
  if (fromBuild) return Promise.resolve(fromBuild)
  if (!clientIdRequest) {
    clientIdRequest = api
      .get<{ clientId?: string }>('/auth/google/config')
      .then((response) => response.data.clientId?.trim() || null)
      .catch((error) => {
        clientIdRequest = null
        console.error('Failed to load Google sign-in config', error)
        return null
      })
  }
  return clientIdRequest
}

let loading: Promise<void> | null = null

function loadScript(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve()
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = GIS_SRC
      script.async = true
      script.defer = true
      script.onload = () => resolve()
      script.onerror = () => {
        loading = null
        reject(new Error('Failed to load Google Identity Services'))
      }
      document.head.appendChild(script)
    })
  }
  return loading
}

export async function renderGoogleButton(
  parent: HTMLElement,
  onCredential: (credential: string) => void,
): Promise<boolean> {
  const clientId = await googleClientId()
  if (!clientId) return false
  await loadScript()
  const gis = window.google!.accounts.id
  gis.initialize({
    client_id: clientId,
    callback: (response) => onCredential(response.credential),
    ux_mode: 'popup',
  })
  gis.renderButton(parent, {
    type: 'standard',
    theme: 'outline',
    size: 'large',
    text: 'signin_with',
    shape: 'rectangular',
    width: parent.clientWidth || 300,
    // language of the Google button — same as the UI
    locale: currentLocale(),
  })
  return true
}
