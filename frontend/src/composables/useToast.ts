// Simple toast notifications without third-party libraries. Shown by ToastHost (mounted in App.vue).
import { readonly, ref } from 'vue'

export type ToastKind = 'success' | 'error' | 'info'

export interface Toast {
  id: number
  kind: ToastKind
  message: string
}

const toasts = ref<Toast[]>([])
let nextId = 1

function dismiss(id: number) {
  toasts.value = toasts.value.filter((t) => t.id !== id)
}

function show(kind: ToastKind, message: string, timeoutMs = kind === 'error' ? 6000 : 3500) {
  const id = nextId++
  // at most three at a time
  toasts.value = [...toasts.value.slice(-2), { id, kind, message }]
  if (timeoutMs > 0) setTimeout(() => dismiss(id), timeoutMs)
  return id
}

export function useToast() {
  return {
    toasts: readonly(toasts),
    success: (message: string) => show('success', message),
    error: (message: string) => show('error', message),
    info: (message: string) => show('info', message),
    dismiss,
  }
}
