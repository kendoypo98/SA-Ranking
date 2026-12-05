// Ranking rules for the leaderboard, kept in one pure function so they are easy to test.
//
//  * A total of 0 means "not scored" (e.g. a score that was cleared by typing zeros). It is never ranked,
//    so nobody can be "first" with 0 points and nobody wears the crown for it.
//  * Real ties share a rank (1, 2, 2, 4): same overall score and same number of supervisors.
//  * Order: highest score, then more supervisors, then name, so the list never jumps around on a refresh.
export function rankRows(rows) {
  const sorted = rows
    .filter((r) => Number.isFinite(r.overall) && r.overall > 0)
    .sort((a, b) => b.overall - a.overall || b.raters - a.raters || a.name.localeCompare(b.name))
  const out = []
  for (const [i, r] of sorted.entries()) {
    const prev = out[i - 1]
    const tied = prev && prev.overall === r.overall && prev.raters === r.raters
    out.push({ ...r, rank: tied ? prev.rank : i + 1 })
  }
  return out
}
