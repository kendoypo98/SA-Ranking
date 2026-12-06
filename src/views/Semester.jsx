import { useCallback, useEffect, useMemo, useState } from 'react'
import { Award, CalendarCheck, CalendarPlus, Download, FileSpreadsheet, GraduationCap, History, Monitor, Play, Printer, RotateCcw, Square, Trophy, X } from 'lucide-react'
import { KINDS, KIND_LIST } from '../criteria.js'
import { endTerm, getTerm, listTerms, reopenTerm, startTerm, termScores } from '../api.js'
import { refreshTerm } from '../term.js'
import { downloadCsv } from '../csv.js'
import { swal } from '../swal.js'
import { toast } from '../toast.js'
import Certificate from '../Certificate.jsx'
import { Avatar, Button, Card, EmptyState, Field, Notice, PageHeader, Segmented, cx, inputCls } from '../ui.jsx'
import Gate from './Gate.jsx'

const day = (iso) => new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
const pct = (v) => `${Number(v).toFixed(2).replace(/\.?0+$/, '')}%`
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`
const winnersText = (list) => (list.length ? list.map((w) => `${w.name} (${pct(w.overall)})`).join(' · ') : 'No scores yet')

/** "1st Semester 2026–2027" for the current date (June to December = 1st semester, January to May = 2nd). */
function suggestName(now = new Date()) {
  const y = now.getFullYear()
  return now.getMonth() >= 5 ? `1st Semester ${y}–${y + 1}` : `2nd Semester ${y - 1}–${y}`
}
const slug = (s) => s.replace(/[^\w]+/g, '_').replace(/^_|_$/g, '')

/* ---------- exports ---------- */
function exportResults(t) {
  const rows = [['Semester', t.name], ['Started', day(t.startedAt)], ['Ended', t.endedAt ? day(t.endedAt) : 'still running'], [], ['List', 'Rank', 'Name', 'Average rating (%)', 'Days scored', 'Evaluators']]
  for (const k of KIND_LIST) for (const r of t.summary[k.id] ?? []) rows.push([k.title, r.rank, r.name, r.overall, r.days, r.raters])
  downloadCsv(`${slug(t.name)}_results.csv`, rows)
}
async function exportScores(t) {
  const scores = await termScores(t.id)
  const crit = KIND_LIST.flatMap((k) => k.criteria.map((c) => ({ key: c.key, label: `${k.id === 'lab' ? 'Lab: ' : ''}${c.short}` })))
  const rows = [['List', 'Name', 'Evaluator', 'Date', 'Total (/100)', ...crit.map((c) => c.label), 'Remarks']]
  for (const s of scores) rows.push([s.kind === 'lab' ? KINDS.lab.title : KINDS.student.title, s.subject, s.evaluator, s.score_date, s.total, ...crit.map((c) => s.details?.[c.key] ?? ''), s.comment ?? ''])
  downloadCsv(`${slug(t.name)}_all_scores.csv`, rows)
  return scores.length
}

/* ---------- one semester's saved results ---------- */
function Detail({ id, issuedBy, onClose, onCertificate }) {
  const [t, setT] = useState(null)
  const [error, setError] = useState('')
  const [kind, setKind] = useState(KINDS.student)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    getTerm(id).then(setT).catch((e) => setError(e.message))
  }, [id])
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && !document.querySelector('dialog.swal, .cert-overlay') && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const rows = t?.summary?.[kind.id] ?? []
  async function scores() {
    setBusy(true)
    try {
      const n = await exportScores(t)
      toast('ok', `Exported ${plural(n, 'score')}.`)
    } catch (e) {
      swal.error({ title: 'Could not export', text: e.message })
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 p-3 backdrop-blur-sm sm:p-8" role="dialog" aria-modal="true" aria-label="Semester results">
      <div className="mx-auto max-w-3xl rounded-[28px] bg-[#f3f2f0] p-5 shadow-2xl sm:p-7 dark:bg-[#121214]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-2xl font-extrabold tracking-tight">{t?.name ?? 'Semester'}</h2>
            {t && (
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                {day(t.startedAt)} – {t.endedAt ? day(t.endedAt) : 'still running'}
                {t.endedBy && <> · ended by {t.endedBy}</>}
                {' · '}{plural(t.summary.scores, 'score')} from {plural(t.summary.evaluators, 'evaluator')}
              </p>
            )}
          </div>
          <button type="button" onClick={onClose} autoFocus aria-label="Close" className="grid size-11 shrink-0 place-items-center rounded-full bg-black/5 hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/20">
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        {error && <div className="mt-4"><Notice>{error}</Notice></div>}
        {!t && !error && <div className="skeleton mt-5 h-64" aria-hidden="true" />}

        {t && (
          <>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Segmented label="List" value={kind.id} onChange={(v) => setKind(KINDS[v])} options={[{ value: 'student', label: KINDS.student.tab, icon: GraduationCap }, { value: 'lab', label: KINDS.lab.tab, icon: Monitor }]} />
              <div className="ml-auto flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" onClick={() => exportResults(t)}><Download className="size-4" aria-hidden="true" />Results (CSV)</Button>
                <Button variant="secondary" size="sm" onClick={scores} loading={busy}><FileSpreadsheet className="size-4" aria-hidden="true" />All scores (CSV)</Button>
              </div>
            </div>

            <Card className="mt-4 overflow-hidden p-0">
              {rows.length === 0 ? (
                <p className="px-5 py-10 text-center text-sm text-slate-500">Nobody was scored in this list.</p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {rows.map((r) => (
                    <li key={r.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                      <span className={cx('grid size-9 shrink-0 place-items-center rounded-full text-sm font-extrabold tabular-nums', r.rank === 1 ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300' : 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300')}>
                        {r.rank}
                      </span>
                      {kind.id === 'lab' ? <Monitor className="size-5 shrink-0 text-sky-500" aria-hidden="true" /> : <Avatar name={r.name} size="sm" />}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{r.name}</span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">{plural(r.days, 'day')} scored · {plural(r.raters, 'evaluator')}</span>
                      </span>
                      <span className="text-lg font-extrabold tabular-nums">{pct(r.overall)}</span>
                      {r.rank <= (kind.id === 'lab' ? 1 : 3) && (
                        <Button variant="secondary" size="sm" aria-label={`Certificate for ${r.name}`} onClick={() => onCertificate({ recipient: r.name, title: kind.id === 'lab' ? 'Best in Laboratory' : 'Best Student Assistant', percent: r.overall, place: r.rank, termName: t.name, date: t.endedAt ?? new Date() })}>
                          <Award className="size-4" aria-hidden="true" /><span className="hidden sm:inline">Certificate</span>
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Signed as {issuedBy || 'the Super Evaluator'}. Certificates are available for the top 3 student assistants and the best laboratory.</p>
          </>
        )}
      </div>
    </div>
  )
}

/* ---------- the page ---------- */
function SemesterPage({ profile }) {
  const [terms, setTerms] = useState(null)
  const [error, setError] = useState('')
  const [name, setName] = useState(suggestName)
  const [detailId, setDetailId] = useState(null)
  const [cert, setCert] = useState(null)

  const load = useCallback(async () => {
    try {
      setTerms(await listTerms())
      setError('')
    } catch (e) {
      setError(e.message)
    }
    refreshTerm()
  }, [])
  useEffect(() => {
    load()
  }, [load])

  const running = terms?.find((t) => t.isOpen) ?? null
  const history = useMemo(() => (terms ?? []).filter((t) => !t.isOpen), [terms])

  async function start() {
    const clean = name.trim()
    if (!clean) return swal.error({ title: 'Name the semester', text: 'For example “1st Semester 2026–2027”.' })
    const res = await swal.fire({
      icon: 'question',
      title: `Start “${clean}”?`,
      text: 'Scoring opens for every evaluator and the leaderboard starts empty.',
      confirmText: 'Yes, start it',
      cancelText: 'Not yet',
      confirmPhrase: 'START',
      preConfirm: () => startTerm(clean),
    })
    if (!res.confirmed) return
    await load()
    swal.success({ title: 'Semester started', text: `${clean} is running. Evaluators can score now.` })
  }

  async function end() {
    const res = await swal.fire({
      icon: 'warning',
      focus: 'cancel',
      title: `End “${running.name}”?`,
      text: `Scoring stops for everyone and the leaderboard resets to empty. The results are saved first (right now: ${winnersText(running.bestStudent)}). You can view, export, print certificates, or reopen this semester later.`,
      confirmText: 'Yes, end it',
      cancelText: 'Keep it running',
      confirmPhrase: 'END SEMESTER',
      preConfirm: () => endTerm(),
    })
    if (!res.confirmed) return
    const done = res.value
    await load()
    const winners = done?.student?.filter((r) => r.rank === 1) ?? []
    const open = await swal.fire({
      icon: 'success',
      title: 'Semester ended',
      text: winners.length ? `Best Student Assistant: ${winners.map((w) => `${w.name} (${pct(w.overall)})`).join(', ')}.` : 'The results were saved. Nobody was scored this semester.',
      confirmText: 'View results & certificate',
      cancelText: 'Close',
      timer: 0,
    })
    if (open.confirmed) setDetailId(running.id)
  }

  async function reopen(t) {
    const res = await swal.fire({
      icon: 'warning',
      title: `Reopen “${t.name}”?`,
      text: 'Its scores count on the leaderboard again and evaluators can score. Its saved results are replaced when you end it again.',
      confirmText: 'Yes, reopen',
      cancelText: 'Cancel',
      confirmPhrase: 'REOPEN',
      preConfirm: () => reopenTerm(t.id),
    })
    if (!res.confirmed) return
    await load()
    toast('ok', `${t.name} is running again.`)
  }

  return (
    <div>
      <PageHeader title="Semester" subtitle="Start and end each evaluation semester. Ending one saves its results, resets the leaderboard and lets you print the certificates." />

      {error && <div className="mb-4"><Notice>{/does not exist|could not find|PGRST202/i.test(error) ? 'The database has not been updated for semesters yet. Run the latest supabase/schema.sql in the Supabase SQL Editor.' : error}</Notice></div>}

      {!terms && !error && <div className="skeleton h-56" aria-hidden="true" />}

      {terms && (
        <Card className="overflow-hidden p-0">
          {running ? (
            <div className="p-5 sm:p-7">
              <p className="flex items-center gap-2 text-sm font-bold text-emerald-700 dark:text-emerald-400">
                <span className="relative flex size-2.5"><span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500 opacity-60" /><span className="relative inline-flex size-2.5 rounded-full bg-emerald-500" /></span>
                Running
              </p>
              <h2 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">{running.name}</h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Started {day(running.startedAt)} · {plural(Math.max(1, Math.round((Date.now() - new Date(running.startedAt)) / 86400000)), 'day')} · {plural(running.scores, 'score')} so far
              </p>
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl bg-amber-50 p-4 dark:bg-amber-500/10">
                  <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300"><Trophy className="size-4" aria-hidden="true" />Leading Student Assistant</p>
                  <p className="mt-1 font-bold">{winnersText(running.bestStudent)}</p>
                </div>
                <div className="rounded-2xl bg-sky-50 p-4 dark:bg-sky-500/10">
                  <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-sky-800 dark:text-sky-300"><Monitor className="size-4" aria-hidden="true" />Leading Laboratory</p>
                  <p className="mt-1 font-bold">{winnersText(running.bestLab)}</p>
                </div>
              </div>
              <div className="mt-6 flex flex-wrap gap-3">
                <Button size="lg" variant="secondary" onClick={() => setDetailId(running.id)}>Live results</Button>
                <button type="button" onClick={end} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-rose-600 px-6 text-[15px] font-semibold text-white shadow-sm shadow-rose-600/30 transition hover:-translate-y-0.5 hover:bg-rose-500">
                  <Square className="size-4" aria-hidden="true" /> End semester
                </button>
              </div>
            </div>
          ) : (
            <div className="p-5 sm:p-7">
              <p className="flex items-center gap-2 text-sm font-bold text-slate-500"><CalendarCheck className="size-4" aria-hidden="true" />No semester is running</p>
              <h2 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">Start a new semester</h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Until you do, evaluators cannot score and the public leaderboard stays empty.</p>
              <div className="mt-5 flex max-w-xl flex-col gap-3 sm:flex-row sm:items-end">
                <Field label="Semester name" className="flex-1">
                  <input className={inputCls} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="1st Semester 2026–2027" />
                </Field>
                <Button size="lg" onClick={start}><Play className="size-4" aria-hidden="true" />Start semester</Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {terms && (
        <section className="mt-8" aria-label="Past semesters">
          <h2 className="flex items-center gap-2 text-lg font-extrabold"><History className="size-5 text-indigo-500" aria-hidden="true" />Past semesters</h2>
          {history.length === 0 ? (
            <div className="mt-4"><EmptyState icon={CalendarPlus} title="Nothing here yet">Ended semesters are saved here with their Best Student Assistant, so you can view, export or reprint certificates any time.</EmptyState></div>
          ) : (
            <ul className="mt-4 grid gap-4 md:grid-cols-2">
              {history.map((t) => (
                <li key={t.id}>
                  <Card className="flex h-full flex-col p-5">
                    <h3 className="text-lg font-extrabold">{t.name}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{day(t.startedAt)} – {day(t.endedAt)} · {plural(t.scores, 'score')}</p>
                    <dl className="mt-3 space-y-2 text-sm">
                      <div><dt className="text-xs font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">Best Student Assistant</dt><dd className="font-semibold">{winnersText(t.bestStudent)}</dd></div>
                      <div><dt className="text-xs font-bold uppercase tracking-wide text-sky-700 dark:text-sky-300">Best in Laboratory</dt><dd className="font-semibold">{winnersText(t.bestLab)}</dd></div>
                    </dl>
                    <div className="mt-auto flex flex-wrap gap-2 pt-4">
                      <Button size="sm" onClick={() => setDetailId(t.id)}><Printer className="size-4" aria-hidden="true" />Results & certificates</Button>
                      {!running && <Button size="sm" variant="secondary" onClick={() => reopen(t)}><RotateCcw className="size-4" aria-hidden="true" />Reopen</Button>}
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {detailId && <Detail id={detailId} issuedBy={profile.full_name} onClose={() => setDetailId(null)} onCertificate={(c) => setCert(c)} />}
      {cert && <Certificate {...cert} issuedBy={profile.full_name} onClose={() => setCert(null)} />}
    </div>
  )
}

export default function Semester() {
  return (
    <Gate>
      {(profile) =>
        profile.can_create_evaluators ? (
          <SemesterPage profile={profile} />
        ) : (
          <EmptyState icon={Award} title="Super Evaluator only">Only the Super Evaluator can start and end semesters.</EmptyState>
        )
      }
    </Gate>
  )
}
