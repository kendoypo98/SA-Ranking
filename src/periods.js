// Rating periods are calendar months, stored as the first day of the month ("YYYY-MM-01").
const pad = (n) => String(n).padStart(2, '0')

export function monthOptions(count = 12) {
  const now = new Date()
  const out = []
  for (let i = 0; i < count; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const value = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`
    const label = d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
    out.push({ value, label })
  }
  return out
}
