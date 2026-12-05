import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Calendar, Check, ChevronRight, ClipboardList, GraduationCap, Lock, Monitor, Search, Trash2 } from 'lucide-react'
import { COMMENT_MAX, KINDS, TOTAL_MAX, bandOf, totalOf } from '../criteria.js'
import { currentPeriod, periodLabel } from '../periods.js'
import { listEntities, listMyEvaluations, myPeriods, removeEvaluation, saveEvaluation } from '../api.js'
import { toast } from '../toast.js'
import { Avatar, Button, Card, EmptyState, Notice, PageHeader, Pager, Segmented, Select, SortSelect, cx, inputCls, tone, usePaging } from '../ui.jsx'
import PeerCard from '../PeerCard.jsx'
import ScoreInput, { isValidScore } from './ScoreInput.jsx'

const blank = (kind) => Object.fromEntries(kind.criteria.map((c) => [c.key, '']))
const fmt = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/0$/, ''))
const FILTERS = [['all', 'All'], ['todo', 'To score'], ['done', 'Scored']]
const SORTS = [
  ['name-asc', 'Name A–Z'],
  ['name-desc', 'Name Z–A'],
  ['todo', 'To score first'],
  ['score-desc', 'Highest score'],
  ['score-asc', 'Lowest score'],
]
const byName = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })

export default function EvaluateForm({ profile }) {
  const current = useMemo(currentPeriod, [])
  const [kind, setKind] = useState(KINDS.student)
  const [period, setPeriod] = useState(current.value)
  const [rated, setRated] = useState([]) // earlier months this supervisor has scores in
  const [entities, setEntities] = useState([])
  const [mine, setMine] = useState({}) // my saved evaluations by entity id
  const [load, setLoad] = useState({ state: 'loading' })
  const [selected, setSelected] = useState(null)
  const [scores, setScores] = useState(blank(KINDS.student))
  const [comment, setComment] = useState('')
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('all')
  const [sort, setSort] = useState('name-asc')
  const [confirmRemove, setConfirmRemove] = useState(false)

  // Months to go back to: the current one, plus every month this supervisor has already scored.
  useEffect(() => {
    myPeriods().then(setRated).catch(() => {})
  }, [])
  const monthOptions = useMemo(
    () => [...new Set([current.value, ...rated])].sort().reverse().map((value) => ({ value, label: periodLabel(value) })),
    [current, rated],
  )

  useEffect(() => {
    let cancelled = false
    setLoad({ state: 'loading' })
    setSelected(null)
    Promise.all([listEntities(kind, { activeOnly: true }), listMyEvaluations(kind, period)])
      .then(([list, m]) => {
        if (cancelled) return
        setEntities(list)
        setMine(m)
        setLoad({ state: 'ready' })
      })
      .catch((e) => !cancelled && setLoad({ state: 'error', message: e.message }))
    return () => {
      cancelled = true
    }
  }, [kind, period])

  // New scores can only be created for the current month; earlier months can be reviewed and corrected.
  const canCreate = period === current.value
  const monthLabel = periodLabel(period)
  const done = entities.filter((s) => mine[s.id]).length
  const pct = entities.length ? Math.round((done / entities.length) * 100) : 0

  const scored = kind.criteria.filter((c) => isValidScore(scores[c.key], c.max)).length
  const complete = scored === kind.criteria.length
  const total = totalOf(kind, scores)

  function open(entity) {
    const prev = mine[entity.id]
    setScores(prev ? Object.fromEntries(kind.criteria.map((c) => [c.key, String(Number(prev[c.key]))])) : blank(kind))
    setComment(prev?.comment ?? '')
    setFormError(null)
    setConfirmRemove(false)
    setSelected(entity)
    window.scrollTo({ top: 0 })
  }

  async function submit(e) {
    e.preventDefault()
    if (!complete || saving) return
    setSaving(true)
    setFormError(null)
    try {
      const row = await saveEvaluation({ kind, entityId: selected.id, period, scores, comment })
      setMine((m) => ({ ...m, [selected.id]: row }))
      toast('ok', `Saved ${selected.name}: ${fmt(total)} / ${TOTAL_MAX}.`)
      setSelected(null)
      window.scrollTo({ top: 0 })
    } catch (err) {
      setFormError(err.message)
    } finally {
      setSaving(false)
    }
  }

  // Filter, sort and page the list. Scores come from this supervisor's own saved totals; unscored items sort last.
  const visible = useMemo(() => {
    const term = q.trim().toLowerCase()
    const total = (s) => (mine[s.id] ? totalOf(kind, mine[s.id]) : null)
    const list = entities.filter((s) => {
      if (filter === 'todo' && mine[s.id]) return false
      if (filter === 'done' && !mine[s.id]) return false
      return !term || s.name.toLowerCase().includes(term)
    })
    const cmp = {
      'name-asc': byName,
      'name-desc': (a, b) => byName(b, a),
      todo: (a, b) => Number(Boolean(mine[a.id])) - Number(Boolean(mine[b.id])) || byName(a, b),
      'score-desc': (a, b) => (total(b) ?? -1) - (total(a) ?? -1) || byName(a, b),
      'score-asc': (a, b) => (total(a) ?? Infinity) - (total(b) ?? Infinity) || byName(a, b),
    }[sort]
    return list.sort(cmp)
  }, [entities, mine, kind, q, filter, sort])
  const paging = usePaging(visible, `${kind.id}|${period}|${q}|${filter}|${sort}`)

  // Two taps: the first arms the button, the second removes only THIS supervisor's score for the month.
  async function remove() {
    if (!confirmRemove) {
      setConfirmRemove(true)
      setTimeout(() => setConfirmRemove(false), 4000)
      return
    }
    setSaving(true)
    try {
      await removeEvaluation({ kind, entityId: selected.id, period })
      setMine((m) => {
        const next = { ...m }
        delete next[selected.id]
        return next
      })
      toast('ok', `Removed your score for ${selected.name}.`)
      setSelected(null)
      window.scrollTo({ top: 0 })
    } catch (err) {
      setFormError(err.message)
    } finally {
      setSaving(false)
      setConfirmRemove(false)
    }
  }

  /* ---------- scoring form ---------- */
  if (selected) {
    const t = tone(total)
    return (
      <form onSubmit={submit} className="pb-28 sm:pb-24">
        <button
          type="button"
          onClick={() => setSelected(null)}
          className="-ml-2 mb-4 flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <ArrowLeft className="size-4" aria-hidden="true" /> All {kind.plural}
        </button>

        <Card className="mb-5 flex items-center gap-4 p-4 sm:p-5">
          {kind.id === 'lab' ? (
            <span aria-hidden="true" className="grid size-14 shrink-0 place-items-center rounded-full bg-gradient-to-br from-sky-500 to-indigo-500 text-white">
              <Monitor className="size-6" />
            </span>
          ) : (
            <Avatar name={selected.name} size="lg" />
          )}
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-extrabold tracking-tight sm:text-2xl">{selected.name}</h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {kind.title} · {monthLabel} · {mine[selected.id] ? 'Updating your earlier score' : 'New score'}
            </p>
          </div>
        </Card>

        <div className="space-y-4">
          {kind.criteria.map((c) => (
            <ScoreInput
              key={c.key}
              id={`c-${c.key}`}
              label={c.label}
              max={c.max}
              value={scores[c.key]}
              onChange={(v) => setScores((s) => ({ ...s, [c.key]: v }))}
            />
          ))}

          <Card className="p-4 sm:p-5">
            <label className="block">
              <span className="text-[15px] font-bold sm:text-base">Remarks</span>
              <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">optional · visible only to administrators</span>
              <textarea
                rows={3}
                maxLength={COMMENT_MAX}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                className={cx(inputCls, 'mt-2 resize-y')}
                placeholder="Anything worth remembering?"
              />
              <span className="mt-1 block text-right text-xs tabular-nums text-slate-500">{comment.length}/{COMMENT_MAX}</span>
            </label>
          </Card>

          {formError && <Notice>{formError}</Notice>}
        </div>

        {/* Sticky save bar, sits above the mobile tab bar */}
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 border-t border-slate-200/80 bg-white/90 backdrop-blur-xl sm:bottom-0 dark:border-slate-800 dark:bg-slate-950/90">
          <div className="mx-auto flex max-w-5xl items-center gap-4 px-4 py-3 sm:px-6">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <strong className={cx('text-2xl font-extrabold tabular-nums', complete && t.text)} aria-live="polite">{fmt(total)}</strong>
                <span className="text-sm font-bold text-slate-400">/ {TOTAL_MAX}</span>
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {complete ? bandOf(total) : `${scored}/${kind.criteria.length} scored`}
                </span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800" aria-hidden="true">
                <div className={cx('h-full rounded-full transition-[width] duration-300', complete ? t.bar : 'bg-indigo-500')} style={{ width: `${Math.min(100, (total / TOTAL_MAX) * 100)}%` }} />
              </div>
            </div>
            {mine[selected.id] && (
              <Button
                type="button"
                size="lg"
                variant="secondary"
                disabled={saving}
                onClick={remove}
                aria-label={confirmRemove ? 'Tap again to remove this score' : 'Remove this score'}
                className={cx(confirmRemove ? '!bg-rose-600 !text-white !ring-rose-600 hover:!bg-rose-500' : 'text-rose-600 dark:text-rose-400')}
              >
                <Trash2 className="size-4" aria-hidden="true" />
                <span className="hidden sm:inline">{confirmRemove ? 'Tap again to remove' : 'Remove score'}</span>
              </Button>
            )}
            <Button size="lg" disabled={!complete} loading={saving}>
              {saving ? 'Saving…' : mine[selected.id] ? 'Update score' : 'Save score'}
            </Button>
          </div>
        </div>
      </form>
    )
  }

  /* ---------- list ---------- */
  return (
    <div>
      <PageHeader title={`Hello${profile?.full_name ? `, ${profile.full_name}` : ''}`} subtitle={kind.title}>
        <Select label="Month" icon={Calendar} value={period} onChange={(e) => setPeriod(e.target.value)} className="w-full sm:w-56">
          {monthOptions.map((m) => (
            <option key={m.value} value={m.value}>{m.label}{m.value === current.value ? ' (current)' : ''}</option>
          ))}
        </Select>
      </PageHeader>

      <Segmented
        label="What to evaluate"
        value={kind.id}
        onChange={(id) => (setKind(KINDS[id]), setScores(blank(KINDS[id])), setQ(''), setFilter('all'))}
        className="mb-5 w-full sm:w-auto"
        options={[
          { value: 'student', label: KINDS.student.tab, icon: GraduationCap },
          { value: 'lab', label: KINDS.lab.tab, icon: Monitor },
        ]}
      />

      {load.state === 'error' && <Notice>{load.message}</Notice>}

      {load.state === 'loading' && (
        <div className="space-y-3" aria-hidden="true">
          <div className="skeleton h-24" />
          {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-[72px]" />)}
        </div>
      )}

      {load.state === 'ready' && entities.length === 0 && (
        <EmptyState icon={ClipboardList} title={`No ${kind.plural} yet`}>
          Open the <a href="#import" className="font-semibold text-indigo-600 underline dark:text-indigo-400">Import</a> tab and upload the ITO Excel file to load the {kind.plural}.
        </EmptyState>
      )}

      {load.state === 'ready' && entities.length > 0 && (
        <>
          <Card className="mb-5 p-4 sm:p-5">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-slate-600 dark:text-slate-400">{monthLabel} progress</p>
                <p className="text-2xl font-extrabold tabular-nums">
                  {done} <span className="text-base font-semibold text-slate-500">of {entities.length} scored</span>
                </p>
              </div>
              <span className="text-lg font-extrabold text-indigo-600 tabular-nums dark:text-indigo-400">{pct}%</span>
            </div>
            <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Scores completed">
              <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-[width] duration-500" style={{ width: `${pct}%` }} />
            </div>
            {done === entities.length && (
              <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                <Check className="size-4" aria-hidden="true" /> All done for {monthLabel}. Tap one to edit its score.
              </p>
            )}
          </Card>

          <div className="mb-4 flex flex-col gap-3 sm:flex-row">
            <label className="relative block flex-1">
              <span className="sr-only">Search</span>
              <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${kind.plural}`} className='min-h-12 w-full rounded-full border-0 bg-black/[0.06] pl-11 pr-4 placeholder:text-slate-500 focus:bg-white focus:ring-2 focus:ring-neutral-900 dark:bg-white/10 dark:focus:bg-white/15 dark:focus:ring-white' />
            </label>
            <Segmented label="Filter" value={filter} onChange={setFilter} options={FILTERS.map(([value, label]) => ({ value, label }))} />
            <SortSelect value={sort} onChange={setSort} options={SORTS} className="w-full sm:w-48" />
          </div>

          {visible.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">Nothing to show for this filter.</p>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {paging.pageItems.map((s, i) => {
                const ev = mine[s.id]
                const locked = !ev && !canCreate // earlier months only allow correcting what was already scored
                const evTotal = ev ? totalOf(kind, ev) : 0
                return (
                  <li key={s.id}>
                    <PeerCard
                      index={i}
                      name={s.name}
                      role={kind.id === 'lab' ? 'Laboratory' : 'Student Assistant'}
                      art={kind.id === 'lab' ? 'lab' : 'person'}
                      topValue={ev ? fmt(evTotal) : '–'}
                      topLabel={ev ? 'Your score' : locked ? 'Closed' : 'To score'}
                      pct={evTotal}
                      tint={ev ? 'bg-emerald-200 dark:bg-emerald-500/40' : undefined}
                      stripText={ev ? `Scored · ${fmt(evTotal)} / ${TOTAL_MAX}` : locked ? `Not scored in ${monthLabel}` : 'Tap to score'}
                      hint={ev ? 'Edit' : locked ? 'Locked' : 'Score'}
                      disabled={locked}
                      onClick={() => open(s)}
                    />
                  </li>
                )
              })}
            </ul>
          )}
          <Pager paging={paging} total={visible.length} />
        </>
      )}
    </div>
  )
}
