// Daily scoring helpers (pure functions, easy to test).
//
// A supervisor scores a person on a DAY: points per criterion, up to 100 in total. The leaderboard score is a
// PERCENTAGE = points earned / points possible over the chosen days. With 100 possible per day that is the
// plain average of the daily totals: 15/20 on day 1 and 10/20 on day 2 -> 25/40 -> 62.5%.
const pad = (n) => String(n).padStart(2, '0')
const parts = (iso) => iso.split('-').map(Number)

/** Local calendar day as YYYY-MM-DD (what "today" means to the person sitting at the screen). */
export const isoDay = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export function addDays(iso, n) {
  const [y, m, d] = parts(iso)
  return isoDay(new Date(y, m - 1, d + n))
}

export function dayLabel(iso, opts = { month: 'short', day: 'numeric', year: 'numeric' }) {
  const [y, m, d] = parts(iso)
  return new Date(y, m - 1, d).toLocaleDateString(undefined, opts)
}

/** 'YYYY-MM-01' -> { from, to } covering that month. '' (all time) -> { from: null, to: null }. */
export function monthRange(value) {
  if (!value) return { from: null, to: null }
  const [y, m] = parts(value)
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return { from: `${y}-${pad(m)}-01`, to: `${y}-${pad(m)}-${pad(last)}` }
}

/** points earned / points possible, as a percentage (rounded to 2 decimals). */
export function percent(earned, possible) {
  return possible > 0 ? Math.round((earned / possible) * 10000) / 100 : 0
}

/** Summary of one person's own daily totals (each out of `max`, 100 by default). */
export function summarize(totals, max = 100) {
  const days = totals.length
  const earned = totals.reduce((a, b) => a + b, 0)
  return { days, earned, possible: days * max, percent: percent(earned, days * max) }
}

/** Entries (any order) -> newest first. */
export const newestFirst = (entries) => [...entries].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))

/** The most recent entry strictly BEFORE `day` (what the supervisor scored last time). */
export const previousBefore = (entries, day) => newestFirst(entries).find((e) => e.date < day) ?? null
