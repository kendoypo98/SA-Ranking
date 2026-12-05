import { useCallback, useEffect, useMemo, useState } from 'react'
import { GraduationCap, Monitor, Users } from 'lucide-react'
import { KIND_LIST, KINDS } from '../criteria.js'
import { listEntities, setEntityActive } from '../api.js'
import { toast } from '../toast.js'
import { Avatar, Card, Notice, PageHeader, Segmented, StatTile, cx } from '../ui.jsx'
import Gate from './Gate.jsx'

function Switch({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={cx('relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200', checked ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-700')}
    >
      <span className={cx('absolute left-0.5 top-0.5 size-6 rounded-full bg-white shadow transition-transform duration-200', checked && 'translate-x-5')} />
    </button>
  )
}

function Manager() {
  const [kind, setKind] = useState(KINDS.student)
  const [lists, setLists] = useState(null) // { student: [...], lab: [...] }
  const [error, setError] = useState(null)

  const refresh = useCallback(async () => {
    try {
      const [student, lab] = await Promise.all(KIND_LIST.map((k) => listEntities(k)))
      setLists({ student, lab })
      setError(null)
    } catch (e) {
      setError(e.message)
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  async function toggle(item) {
    try {
      await setEntityActive(kind, item.id, !item.active)
      toast('ok', `${item.name} ${item.active ? 'deactivated' : 'reactivated'}.`)
      await refresh()
    } catch (err) {
      toast('error', err.message)
    }
  }

  const items = lists?.[kind.id]
  const active = (id) => lists?.[id].filter((s) => s.active).length ?? 0

  return (
    <div className="space-y-10">
      <section>
        <PageHeader title="Manage" subtitle="Control who appears on the lists. Scoring progress now lives on the Evaluate dashboard." />
        <div className="mb-6 grid gap-3 sm:grid-cols-2">
          <StatTile icon={Users} label="Active students" value={active('student')} loading={!lists} />
          <StatTile icon={Monitor} label="Active laboratories" value={active('lab')} loading={!lists} />
        </div>

        {error && <div className="mb-4"><Notice>{error}</Notice></div>}

        <Card className="p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold">Lists</h2>
            <Segmented
              label="List"
              value={kind.id}
              onChange={(id) => setKind(KINDS[id])}
              options={[
                { value: 'student', label: KINDS.student.tab, icon: GraduationCap },
                { value: 'lab', label: KINDS.lab.tab, icon: Monitor },
              ]}
            />
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Inactive {kind.plural} are hidden from scoring and from the leaderboard. Add new ones in the Import tab.
          </p>

          <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
            {!items && [0, 1, 2].map((i) => <li key={i} className="py-3"><div className="skeleton h-11" /></li>)}
            {items?.map((s) => (
              <li key={s.id} className="flex items-center gap-3.5 py-3">
                {kind.id === 'lab' ? (
                  <span aria-hidden="true" className={cx('grid size-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-sky-500 to-indigo-500 text-white', !s.active && 'opacity-40 grayscale')}>
                    <Monitor className="size-5" />
                  </span>
                ) : (
                  <Avatar name={s.name} className={cx(!s.active && 'opacity-40 grayscale')} />
                )}
                <span className="min-w-0 flex-1">
                  <span className={cx('block truncate font-semibold', !s.active && 'text-slate-400 line-through dark:text-slate-500')}>{s.name}</span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">{s.active ? 'Active' : 'Inactive · hidden'}</span>
                </span>
                <Switch checked={s.active} onChange={() => toggle(s)} label={`${s.active ? 'Deactivate' : 'Reactivate'} ${s.name}`} />
              </li>
            ))}
            {items?.length === 0 && <li className="py-8 text-center text-sm text-slate-500">Nothing here yet. Use the Import tab to add some.</li>}
          </ul>
        </Card>
      </section>
    </div>
  )
}

export default function Admin() {
  return <Gate>{() => <Manager />}</Gate>
}
