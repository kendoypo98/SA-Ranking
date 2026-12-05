import { useEffect, useRef, useState } from 'react'
import { GraduationCap, History, Monitor, Search, X } from 'lucide-react'
import { fetchActivityPage } from './api.js'
import { ActivityRow, useActivity } from './ActivityFeed.jsx'
import { closeHistory, useHistoryOpen } from './historyStore.js'
import { PAGE_SIZES, Pager, Segmented, SortSelect } from './ui.jsx'

const SORTS = [
  ['newest', 'Newest first'],
  ['oldest', 'Oldest first'],
  ['evaluator', 'Evaluator A–Z'],
  ['person', 'Person A–Z'],
]

/** Mounted once on the evaluator page; shows the pop-up whenever someone calls openHistory(). */
export function HistoryHost() {
  return useHistoryOpen() ? <HistoryDialog onClose={closeHistory} /> : null
}

/**
 * The whole activity history in a native <dialog> (Esc / backdrop / X close it): sortable, filterable, searchable and
 * paged. All of that happens in the database (activity_page), so it stays fast however long the history gets.
 * It never shows points.
 */
function HistoryDialog({ onClose }) {
  const ref = useRef(null)
  const activity = useActivity()
  const head = activity.items[0]?.id // changes when anyone scores, so an open pop-up stays current
  const [sort, setSort] = useState('newest')
  const [kind, setKind] = useState('')
  const [q, setQ] = useState('')
  const [term, setTerm] = useState('') // the search text, after a short pause in typing
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(PAGE_SIZES[0])
  const [data, setData] = useState({ rows: [], total: 0 })
  const [state, setState] = useState('loading') // loading | ready | error

  useEffect(() => {
    const d = ref.current
    d.showModal()
    return () => d.open && d.close()
  }, [])
  // NOTE: like the score dialog, do not wire the dialog's own "close" event to onClose (React dev double-runs the
  // effect above, which would close it again straight away). Esc goes through "cancel"; X and backdrop call onClose.

  useEffect(() => {
    const t = setTimeout(() => setTerm(q), 300)
    return () => clearTimeout(t)
  }, [q])
  useEffect(() => setPage(1), [sort, kind, term, size])

  useEffect(() => {
    let stale = false
    fetchActivityPage({ limit: size, offset: (page - 1) * size, sort, search: term, kind: kind || null })
      .then((r) => {
        if (stale) return
        if (r.rows.length === 0 && page > 1) return setPage(1) // the list shrank under us
        setData(r)
        setState('ready')
      })
      .catch(() => !stale && setState('error'))
    return () => {
      stale = true
    }
  }, [page, size, sort, kind, term, head])

  const pageCount = Math.max(1, Math.ceil(data.total / size))
  const paging = { page, pageCount, size, setSize, setPage, start: (page - 1) * size }

  return (
    <dialog
      ref={ref}
      onCancel={(e) => (e.preventDefault(), onClose())}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby="history-title"
      className="m-auto w-[min(96vw,760px)] overflow-hidden rounded-[32px] bg-[#f7f6f4] p-0 text-slate-900 shadow-2xl backdrop:bg-black/50 backdrop:backdrop-blur-sm dark:bg-neutral-900 dark:text-slate-100"
    >
      <div className="flex max-h-[92dvh] flex-col">
        <div className="relative px-5 pb-3 pt-6 sm:px-7">
          <button type="button" onClick={onClose} aria-label="Close" className="absolute right-4 top-4 grid size-10 place-items-center rounded-full bg-black/5 hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/20">
            <X className="size-5" />
          </button>
          <h2 id="history-title" className="flex items-center gap-2 pr-12 text-2xl font-black tracking-tight">
            <History className="size-6 text-indigo-500" aria-hidden="true" /> Activity history
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Everything evaluators scored, updated or removed (kept for 120 days). Points are never shown.
          </p>

          <div className="mt-4 flex flex-col gap-3">
            <label className="relative block">
              <span className="sr-only">Search the history</span>
              <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search by evaluator or by person"
                className="min-h-12 w-full rounded-full border-0 bg-black/[0.06] pl-11 pr-4 placeholder:text-slate-500 focus:bg-white focus:ring-2 focus:ring-neutral-900 dark:bg-white/10 dark:focus:bg-white/15 dark:focus:ring-white"
              />
            </label>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Segmented
                label="Show"
                value={kind}
                onChange={setKind}
                className="w-full sm:w-auto"
                options={[
                  { value: '', label: 'All' },
                  { value: 'student', label: 'Students', icon: GraduationCap },
                  { value: 'lab', label: 'Labs', icon: Monitor },
                ]}
              />
              <SortSelect value={sort} onChange={setSort} options={SORTS} className="w-full sm:ml-auto sm:w-48" />
            </div>
          </div>
        </div>

        <div className="min-h-[14rem] flex-1 overflow-auto px-5 sm:px-7" aria-live="polite">
          {state === 'loading' && <div className="skeleton my-2 h-48" aria-hidden="true" />}
          {state === 'error' && <p className="py-10 text-center text-sm text-rose-600">Could not load the history. Please try again.</p>}
          {state === 'ready' && data.rows.length === 0 && (
            <p className="py-12 text-center text-sm text-slate-500">{term || kind ? 'Nothing matches those filters.' : 'No activity yet.'}</p>
          )}
          {state === 'ready' && data.rows.length > 0 && (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.rows.map((a) => (
                <ActivityRow key={a.id} a={a} me={activity.me} when compact />
              ))}
            </ul>
          )}
        </div>

        <div className="border-t border-slate-200/70 px-5 pb-5 pt-1 sm:px-7 dark:border-slate-800">
          {state === 'ready' && data.total <= PAGE_SIZES[0] && (
            <p className="pt-4 text-sm text-slate-600 dark:text-slate-400">{data.total} {data.total === 1 ? 'entry' : 'entries'}</p>
          )}
          <Pager paging={paging} total={data.total} scroll={false} />
        </div>
      </div>
    </dialog>
  )
}
