// SWAL: SweetAlert-style pop-ups that match the app (see Swal.jsx for how they look and move).
//
//   const res = await swal.fire({ icon: 'danger', title: 'Delete it?', text: '...', confirmText: 'Yes, delete',
//                                  cancelText: 'Keep', preConfirm: () => doTheDelete() })
//   if (res.confirmed) ...
//
//   if (await swal.confirm({ title: 'Discard changes?' })) ...      // true / false
//   await swal.success({ title: 'Saved', text: '...', timer: 2400 }) // closes itself
//
// `confirmPhrase: 'Ann'` makes the confirm button wait until that text is typed (case-insensitive).
// `preConfirm` may be async: the confirm button shows a spinner while it runs, a thrown error is shown INSIDE the
// pop-up (it stays open so the person can retry), and its return value arrives as `res.value`.
// Calls are queued: opening a second pop-up while one is showing waits for the first to close.
import { useSyncExternalStore } from 'react'

export const ICONS = ['success', 'error', 'warning', 'danger', 'info', 'question']

let seq = 0
let current = null
const queue = []
const subs = new Set()
const emit = () => subs.forEach((fn) => fn())
const pump = () => {
  if (current || !queue.length) return
  current = queue.shift()
  emit()
}

/** Open a pop-up. Resolves with { confirmed, dismiss, value }. dismiss: 'cancel' | 'backdrop' | 'esc' | 'timer' | null. */
export function fire(options = {}) {
  return new Promise((resolve) => {
    queue.push({
      id: ++seq,
      icon: 'info',
      title: '',
      text: '',
      content: null,
      confirmText: 'OK',
      cancelText: 'Cancel',
      showCancel: Boolean(options.cancelText),
      focus: options.icon === 'danger' ? 'cancel' : 'confirm', // never default to the destructive button
      allowOutsideClick: true,
      allowEscape: true,
      timer: 0,
      preConfirm: null,
      confirmPhrase: '', // when set, the person must type it before the confirm button works (for the riskiest actions)
      ...options,
      resolve,
    })
    pump()
  })
}

/** Called by the host when the current pop-up has finished closing. */
export function settle(result) {
  const c = current
  current = null
  emit()
  c?.resolve(result)
  pump()
}

export const getCurrent = () => current
export const useSwal = () =>
  useSyncExternalStore((fn) => (subs.add(fn), () => subs.delete(fn)), getCurrent)

export const swal = {
  fire,
  /** true when the person pressed the confirm button. */
  confirm: async (o = {}) => (await fire({ icon: 'question', showCancel: true, confirmText: 'Yes', cancelText: 'Cancel', ...o })).confirmed,
  success: (o = {}) => fire({ icon: 'success', timer: 2400, ...o }),
  error: (o = {}) => fire({ icon: 'error', ...o }),
  info: (o = {}) => fire({ icon: 'info', ...o }),
  warning: (o = {}) => fire({ icon: 'warning', ...o }),
}
