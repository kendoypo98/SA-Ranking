import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Bell, Check, ChevronLeft, ChevronRight, ClipboardList, GraduationCap, History, ListChecks, Monitor, Search, Trash2, Trophy } from 'lucide-react'
import { COMMENT_MAX, KINDS, TOTAL_MAX, bandOf, totalOf } from '../criteria.js'
import { addDays, dayLabel, isoDay, newestFirst, previousBefore, summarize } from '../scoring.js'
import { listEntities, listMyEvaluations, listMyHistory } from '../api.js'
import { cachedLoad, isQueued, overlayHistory, overlayMine, removeOrQueue, saveOrQueue, useOutbox } from '../offline.js'
import { swal } from '../swal.js'
import { Avatar, Bar, Button, Card, DateField, EmptyState, Notice, PageHeader, Pager, Segmented, SortSelect, cx, inputCls, tone, usePaging } from '../ui.jsx'
import { CalendarOff } from 'lucide-react'
import { noSemester, useTerm } from '../term.js'
import PeerCard from '../PeerCard.jsx'
import ProgressList from '../ProgressList.jsx'
import { ActivityFeed } from '../ActivityFeed.jsx'
import { Detail, Panel, useLeaderboard } from '../leaderboardParts.jsx'
import ScoreInput, { isValidScore } from './ScoreInput.jsx'

const blank = (kind) => Object.fromEntries(kind.criteria.map((c) => [c.key, '']))
const fmt = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/0$/, ''))
const short = (iso) => dayLabel(iso, { month: 'short', day: 'numeric' })
const HISTORY_DAYS = 120 // how far back "previous scores" reach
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
  const today = useMemo(() => isoDay(), [])
  const yesterday = addDays(today, -1)
  const [kind, setKind] = useState(KINDS.student)
  const [day, setDay] = useState(today)
  const [entities, setEntities] = useState([])
  const [mine, setMine] = useState({}) // my scores for the chosen DAY, by person / laboratory id
  const [history, setHistory] = useState({}) // all my earlier scores, by id (newest first)
  const [load, setLoad] = useState({ state: 'loading' })
  const [selected, setSelected] = useState(null)
  const [scores, setScores] = useState(blank(KINDS.student))
  const [comment, setComment] = useState('')
  const [formError, setFormError] = useState(null)
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('all')
  const [sort, setSort] = useState('name-asc')
  const [baseline, setBaseline] = useState('') // what the form held when it opened, to tell if anything changed

  const outbox = useOutbox() // scores saved without signal and still waiting to be sent
  const termState = useTerm()

  const loadHistory = useCallback(
    () => cachedLoad(`history:${kind.id}`, () => listMyHistory(kind, addDays(today, -HISTORY_DAYS))).then((h) => overlayHistory(kind, h)),
    [kind, today],
  )
  const refreshHistory = useCallback(() => loadHistory().then(setHistory).catch(() => {}), [loadHistory])

  useEffect(() => {
    let cancelled = false
    setLoad({ state: 'loading' })
    setSelected(null)
    // Each list is remembered on this device, so the screen still opens when the signal drops.
    Promise.all([
      cachedLoad(`names:${kind.id}`, () => listEntities(kind, { activeOnly: true })),
      cachedLoad(`mine:${kind.id}:${day}`, () => listMyEvaluations(kind, day)),
      loadHistory(),
    ])
      .then(([list, m, h]) => {
        if (cancelled) return
        setEntities(list)
        setMine(overlayMine(kind, day, m)) // plus anything saved offline that has not been sent yet
        setHistory(h)
        setLoad({ state: 'ready' })
      })
      .catch((e) => !cancelled && setLoad({ state: 'error', message: e.message }))
    return () => {
      cancelled = true
    }
  }, [kind, day, today, loadHistory])

  // New scores: today or yesterday only (the database enforces the same window). Older days can be corrected.
  const canCreate = day >= yesterday && day <= today
  const dayName = day === today ? 'Today' : day === yesterday ? 'Yesterday' : dayLabel(day)
  const done = entities.filter((s) => mine[s.id]).length
  const pct = entities.length ? Math.round((done / entities.length) * 100) : 0

  const entriesOf = (id) => (history[id] ?? []).map((e) => ({ ...e, total: totalOf(kind, e) }))
  const scored = kind.criteria.filter((c) => isValidScore(scores[c.key], c.max)).length
  const complete = scored === kind.criteria.length
  const total = totalOf(kind, scores)
  const dirty = JSON.stringify({ scores, comment }) !== baseline

  function open(entity) {
    const prev = mine[entity.id]
    const start = prev ? Object.fromEntries(kind.criteria.map((c) => [c.key, String(Number(prev[c.key]))])) : blank(kind)
    setScores(start)
    setComment(prev?.comment ?? '')
    setBaseline(JSON.stringify({ scores: start, comment: prev?.comment ?? '' }))
    setFormError(null)
    setSelected(entity)
    window.scrollTo({ top: 0 })
  }

  // Asks first (SWAL). The save runs inside the pop-up: spinner while it works, and a failure is shown there too.
  async function submit(e) {
    e.preventDefault()
    if (!complete) return
    setFormError(null)
    const updating = Boolean(mine[selected.id])
    const person = selected
    const res = await swal.fire({
      icon: 'question',
      title: updating ? 'Update this score?' : 'Save this score?',
      text: `${person.name}: ${fmt(total)} / ${TOTAL_MAX} (${bandOf(total)}) for ${dayName.toLowerCase()}.`,
      confirmText: updating ? 'Yes, update' : 'Yes, save',
      cancelText: 'Review',
      preConfirm: () => saveOrQueue({ kind, entity: person, day, scores, comment }),
    })
    if (!res.confirmed) return
    const { row, queued } = res.value
    setMine((m) => ({ ...m, [person.id]: row }))
    refreshHistory()
    setSelected(null)
    window.scrollTo({ top: 0 })
    if (queued) {
      swal.info({ title: 'Saved on this device', text: `No signal right now. ${person.name}'s score (${fmt(total)} / ${TOTAL_MAX}) will be sent automatically when you are back online, and you will be told.`, confirmText: 'OK' })
    } else {
      swal.success({ title: updating ? 'Score updated' : 'Score saved', text: `${person.name}: ${fmt(total)} / ${TOTAL_MAX} for ${dayName.toLowerCase()}.`, timer: 1800 })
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
  const paging = usePaging(visible, `${kind.id}|${day}|${q}|${filter}|${sort}`)

  // Dashboard sidebar: the live leaderboard for this list (this month or all time) and its details dialog.
  const [boardAll, setBoardAll] = useState(false)
  const board = useLeaderboard(kind, boardAll ? '' : `${today.slice(0, 7)}-01`)
  const [boardOpenId, setBoardOpenId] = useState(null)
  const boardOpen = board.rows.find((r) => r.id === boardOpenId) ?? null

  // Removes only THIS evaluator's score for the day, after a SWAL confirmation (spinner while it runs).
  async function remove() {
    const res = await swal.fire({
      icon: 'danger',
      title: 'Remove this score?',
      text: `Your score for ${selected.name} on ${dayName.toLowerCase()} will be deleted. Other evaluators' scores are not affected.`,
      confirmText: 'Yes, remove',
      cancelText: 'Keep it',
      preConfirm: () => removeOrQueue({ kind, entity: selected, day }), // no signal: kept on this device, done later
    })
    if (!res.confirmed) return
    setMine((m) => {
      const next = { ...m }
      delete next[selected.id]
      return next
    })
    refreshHistory()
    if (res.value?.queued) swal.info({ title: 'Removal saved on this device', text: `No signal right now. The removal for ${selected.name} will happen when you are back online.`, confirmText: 'OK' })
    else swal.success({ title: 'Score removed', text: `Your score for ${selected.name} on ${dayName.toLowerCase()} was removed.`, timer: 1800 })
    setSelected(null)
    window.scrollTo({ top: 0 })
  }

  // Leaving the form with typed-but-unsaved changes asks first.
  async function leave() {
    if (dirty) {
      const discard = await swal.confirm({
        icon: 'warning',
        title: 'Discard your changes?',
        text: 'You typed scores or remarks that are not saved yet.',
        confirmText: 'Discard',
        cancelText: 'Keep editing',
      })
      if (!discard) return
    }
    setSelected(null)
  }

  /* ---------- scoring form ---------- */
  if (selected) {
    const t = tone(total)
    const entries = entriesOf(selected.id)
    const prev = previousBefore(entries, day) // what I gave last time, before this day
    const mineAvg = summarize(entries.map((e) => e.total))
    return (
      <form onSubmit={submit} className="pb-28 sm:pb-24">
        <button
          type="button"
          onClick={leave}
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
              {kind.title} · {dayLabel(day)} · {mine[selected.id] ? 'Updating your score for this day' : 'New score'}
            </p>
          </div>
        </Card>

        {entries.length > 0 && (
          <Card className="mb-5 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-[15px] font-bold sm:text-base">
                <History className="size-4 text-indigo-500" aria-hidden="true" /> Your previous scores
              </h2>
              <p className="text-sm font-semibold text-slate-600 dark:text-slate-400">
                Average <span className={cx('tabular-nums', tone(mineAvg.percent).text)}>{fmt(mineAvg.percent)}%</span> over {mineAvg.days} day{mineAvg.days === 1 ? '' : 's'}
              </p>
            </div>
            <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
              {newestFirst(entries).slice(0, 8).map((e) => (
                <li key={e.date} className={cx('flex items-center gap-3 py-2.5 text-sm', e.date === day && 'font-semibold')}>
                  <span className="w-28 shrink-0 text-slate-700 dark:text-slate-300">
                    {dayLabel(e.date, { weekday: 'short', month: 'short', day: 'numeric' })}
                  </span>
                  <Bar value={e.total} max={TOTAL_MAX} barClass={tone(e.total).bar} label={`${dayLabel(e.date)}: ${fmt(e.total)} out of ${TOTAL_MAX}`} className="flex-1" />
                  <span className={cx('w-16 shrink-0 text-right font-bold tabular-nums', tone(e.total).text)}>{fmt(e.total)}%</span>
                  {e.date === day && <span className="hidden rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-bold text-indigo-700 sm:inline dark:bg-indigo-950 dark:text-indigo-300">this day</span>}
                </li>
              ))}
            </ul>
            {entries.length > 8 && <p className="mt-2 text-xs text-slate-500">Showing the latest 8 of {entries.length} days.</p>}
          </Card>
        )}

        <div className="space-y-4">
          {kind.criteria.map((c) => (
            <ScoreInput
              key={c.key}
              id={`c-${c.key}`}
              label={c.label}
              max={c.max}
              value={scores[c.key]}
              onChange={(v) => setScores((s) => ({ ...s, [c.key]: v }))}
              last={prev ? { value: Number(prev[c.key]), label: short(prev.date) } : undefined}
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
              <Button type="button" size="lg" variant="secondary" onClick={remove} aria-label="Remove this score" className="text-rose-600 dark:text-rose-400">
                <Trash2 className="size-4" aria-hidden="true" />
                <span className="hidden sm:inline">Remove score</span>
              </Button>
            )}
            <Button size="lg" disabled={!complete}>
              {mine[selected.id] ? 'Update score' : 'Save score'}
            </Button>
          </div>
        </div>
      </form>
    )
  }

  /* ---------- no semester running: scoring is on hold ---------- */
  if (noSemester(termState)) {
    return (
      <EmptyState icon={CalendarOff} title="No semester is running">
        Scoring is on hold. The Super Evaluator starts each semester
        {profile?.can_create_evaluators ? <> from the <a href="#semester" className="font-semibold text-indigo-600 underline dark:text-indigo-400">Semester</a> tab.</> : '. You will be able to score again as soon as it starts.'}
      </EmptyState>
    )
  }

  /* ---------- list (the dashboard) ---------- */
  const boardControls = (
    <div className="mx-auto mt-3 flex w-fit rounded-full bg-white/10 p-1 text-xs font-semibold" role="group" aria-label="Leaderboard period">
      {[['This month', false], ['All time', true]].map(([label, all]) => (
        <button
          key={label}
          type="button"
          aria-pressed={boardAll === all}
          onClick={() => setBoardAll(all)}
          className={cx('min-h-8 rounded-full px-3.5 transition-colors', boardAll === all ? 'bg-white text-black' : 'text-white/70 hover:text-white')}
        >
          {label}
        </button>
      ))}
    </div>
  )

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(300px,360px)]">
      <div className="min-w-0">
      <PageHeader title={`Hello${profile?.full_name ? `, ${profile.full_name}` : ''}`} subtitle={`${kind.title} · scored every day`}>
        <div className="flex w-full items-center gap-1.5 sm:w-auto">
          <button
            type="button"
            onClick={() => setDay(addDays(day, -1))}
            aria-label="Previous day"
            className="grid size-11 shrink-0 place-items-center rounded-full bg-black/5 hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/20"
          >
            <ChevronLeft className="size-5" />
          </button>
          <DateField label="Day to score" value={day} max={today} onChange={setDay} className="min-w-0 flex-1 sm:w-48 sm:flex-none" />
          <button
            type="button"
            onClick={() => setDay(addDays(day, 1))}
            disabled={day >= today}
            aria-label="Next day"
            className="grid size-11 shrink-0 place-items-center rounded-full bg-black/5 hover:bg-black/10 disabled:opacity-40 dark:bg-white/10 dark:hover:bg-white/20"
          >
            <ChevronRight className="size-5" />
          </button>
          {day !== today && (
            <Button variant="secondary" size="sm" onClick={() => setDay(today)}>Today</Button>
          )}
        </div>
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

      {/* Phones: the dashboard panels are below the list, so offer a one-tap jump to each */}
      <nav aria-label="Jump to" className="-mt-2 mb-5 flex gap-2 overflow-x-auto lg:hidden">
        {[['dash-board', 'Leaderboard', Trophy], ['dash-progress', 'Progress', ListChecks], ['dash-activity', 'Activity', Bell]].map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            className="flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-black/5 px-3.5 text-sm font-semibold text-slate-700 hover:bg-black/10 dark:bg-white/10 dark:text-slate-200"
          >
            <Icon className="size-4" aria-hidden="true" /> {label}
          </button>
        ))}
      </nav>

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
                <p className="text-sm font-semibold text-slate-600 dark:text-slate-400">{dayName} · {dayLabel(day)}</p>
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
                <Check className="size-4" aria-hidden="true" /> All done for {dayName.toLowerCase()}. Tap one to edit its score.
              </p>
            )}
            {!canCreate && (
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
                New scores can only be added for today and yesterday. You can still correct scores you already gave on this day.
              </p>
            )}
          </Card>

          <div className="mb-4 flex flex-col gap-3 sm:flex-row">
            <label className="relative block flex-1">
              <span className="sr-only">Search</span>
              <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${kind.plural}`} className="min-h-12 w-full rounded-full border-0 bg-black/[0.06] pl-11 pr-4 placeholder:text-slate-500 focus:bg-white focus:ring-2 focus:ring-neutral-900 dark:bg-white/10 dark:focus:bg-white/15 dark:focus:ring-white" />
            </label>
            <Segmented label="Filter" value={filter} onChange={setFilter} options={FILTERS.map(([value, label]) => ({ value, label }))} />
            <SortSelect value={sort} onChange={setSort} options={SORTS} className="w-full sm:w-48" />
          </div>

          {visible.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">Nothing to show for this filter.</p>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
              {paging.pageItems.map((s, i) => {
                const ev = mine[s.id]
                const locked = !ev && !canCreate // days outside the window only allow correcting what was already scored
                const evTotal = ev ? totalOf(kind, ev) : 0
                const entries = entriesOf(s.id)
                const prev = previousBefore(entries, day) // the last score I gave before this day
                const avg = summarize(entries.map((e) => e.total))
                return (
                  <li key={s.id}>
                    <PeerCard
                      index={i}
                      name={s.name}
                      role={prev ? `Previous (${short(prev.date)}): ${fmt(prev.total)} / ${TOTAL_MAX}` : kind.id === 'lab' ? 'Laboratory' : 'Student Assistant'}
                      art={kind.id === 'lab' ? 'lab' : 'person'}
                      topValue={ev ? fmt(evTotal) : '–'}
                      topLabel={ev ? 'Scored' : locked ? 'Closed' : 'To score'}
                      pct={ev ? evTotal : avg.percent}
                      tint={ev ? 'bg-emerald-200 dark:bg-emerald-500/40' : undefined}
                      stripText={
                        ev
                          ? `${fmt(evTotal)} / ${TOTAL_MAX}${isQueued(outbox, kind.id, s.id, day) ? ' · waiting to sync' : ''}`
                          : avg.days
                            ? `Average ${fmt(avg.percent)}% · ${avg.days} day${avg.days === 1 ? '' : 's'}`
                            : locked
                              ? `Not scored on ${short(day)}`
                              : 'Tap to score'
                      }
                      hint={ev ? 'Edit' : locked ? 'Closed' : 'Score'}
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

      {/* Right column on wide screens, below the list on phones: how the ranking stands, who has scored, what happened */}
      <aside aria-label="Dashboard" className="min-w-0 space-y-6">
        <div id="dash-board" className="scroll-mt-24">
          <Panel
            kind={kind}
            rows={board.rows}
            loading={board.status === 'loading'}
            onOpen={(r) => setBoardOpenId(r.id)}
            controls={boardControls}
          />
        </div>
        <div id="dash-progress" className="scroll-mt-24">
          <ProgressList day={day} />
        </div>
        <div id="dash-activity" className="scroll-mt-24">
          <ActivityFeed />
        </div>
      </aside>

      {boardOpen && <Detail kind={kind} r={boardOpen} onClose={() => setBoardOpenId(null)} />}
    </div>
  )
}
