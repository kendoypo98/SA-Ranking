// Tiny toast store (framework-neutral, like auth.js). <Toaster/> renders it.
let toasts = []
let nextId = 0
const subs = new Set()
const emit = () => subs.forEach((fn) => fn())

export const getToasts = () => toasts
export function subscribeToasts(fn) {
  subs.add(fn)
  return () => subs.delete(fn)
}

export function dismissToast(id) {
  toasts = toasts.filter((t) => t.id !== id)
  emit()
}

export function toast(kind, text) {
  const t = { id: ++nextId, kind, text }
  toasts = [...toasts, t].slice(-3)
  emit()
  setTimeout(() => dismissToast(t.id), kind === 'error' ? 6000 : 3800)
}
