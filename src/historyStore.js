// Open / closed state of the full-history pop-up, so the bell and the dashboard card can both open it.
import { useSyncExternalStore } from 'react'

let open = false
const subs = new Set()
const emit = () => subs.forEach((fn) => fn())

export const openHistory = () => { open = true; emit() }
export const closeHistory = () => { open = false; emit() }
export const useHistoryOpen = () =>
  useSyncExternalStore((fn) => (subs.add(fn), () => subs.delete(fn)), () => open)
