// Rating periods are calendar months, stored as the first day of the month ("YYYY-MM-01").
// Months are UTC so they always match the database's own "current month" (see schema.sql),
// whatever timezone the browser is in.
const pad = (n) => String(n).padStart(2, '0')

const labelOf = (y, m) =>
  new Date(Date.UTC(y, m, 1)).toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' })

/** "2026-12-01" -> "December 2026" */
export function periodLabel(value) {
  const [y, m] = value.split('-').map(Number)
  return labelOf(y, m - 1)
}

export function monthOptions(count = 12) {
  const now = new Date()
  const out = []
  for (let i = 0; i < count; i++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1))
    const y = d.getUTCFullYear()
    const m = d.getUTCMonth()
    out.push({ value: `${y}-${pad(m + 1)}-01`, label: labelOf(y, m) })
  }
  return out
}

/** The only month new ratings can be created for: the current one. */
export const currentPeriod = () => monthOptions(1)[0]
