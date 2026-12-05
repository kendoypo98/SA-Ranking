import { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, GraduationCap, Monitor, Pencil, Search, Trash2, X } from 'lucide-react'
import { KINDS } from '../criteria.js'
import { cleanName, deleteEntity, listEntities, renameEntity, setEntityActive } from '../api.js'
import { toast } from '../toast.js'
import { useAuth } from '../hooks.js'
import { Avatar, Button, Card, EmptyState, PageHeader, Pager, Segmented, SortSelect, Switch, cx, inputCls, usePaging } from '../ui.jsx'
import Gate from './Gate.jsx'

const SORTS = [
  ['name-asc', 'Name A–Z'],
  ['name-desc', 'Name Z–A'],
  ['newest', 'Newest first'],
  ['inactive', 'Inactive first'],
]
const byName = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
const SORTERS = {
  'name-asc': byName,
  'name-desc': (a, b) => byName(b, a),
  newest: (a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? '') || byName(a, b),
  inactive: (a, b) => Number(a.active) - Number(b.active) || byName(a, b),
}

function ManageLists() {
  const isAdmin = useAuth().profile?.role === 'admin' // the database only lets admins delete
  const [kind, setKind] = useState(KINDS.student)
  const [items, setItems] = useState(null)
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('all') // all | active | inactive
  const [sort, setSort] = useState('name-asc')
  const [editing, setEditing] = useState(null) // { id, name }
  const [confirm, setConfirm] = useState(null) // id awaiting delete confirmation
  const [busy, setBusy] = useState(false)
  const [switching, setSwitching] = useState(null) // id whose active switch is being saved

  const reload = useCallback(async () => {
    try {
      setItems(await listEntities(kind))
    } catch (e) {
      toast('error', e.message)
    }
  }, [kind])

  useEffect(() => {
    setItems(null)
    setEditing(null)
    setConfirm(null)
    setQ('')
    setStatus('all')
    reload()
  }, [reload])

  const counts = useMemo(() => {
    const all = items ?? []
    return { all: all.length, active: all.filter((i) => i.active).length, inactive: all.filter((i) => !i.active).length }
  }, [items])

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase()
    return (items ?? [])
      .filter((i) => (status === 'all' || (status === 'active') === i.active) && (!term || i.name.toLowerCase().includes(term)))
      .sort(SORTERS[sort])
  }, [items, q, status, sort])
  const paging = usePaging(rows, `${kind.id}|${q}|${status}|${sort}`)

  async function toggle(item) {
    setSwitching(item.id)
    try {
      await setEntityActive(kind, item.id, !item.active)
      toast('ok', item.active ? `${item.name} is now inactive: hidden from scoring and the leaderboard.` : `${item.name} is active again.`)
      await reload()
    } catch (err) {
      toast('error', err.message)
    } finally {
      setSwitching(null)
    }
  }

  async function saveName(e) {
    e.preventDefault()
    if (cleanName(editing.name) === items.find((i) => i.id === editing.id)?.name) return setEditing(null)
    setBusy(true)
    try {
      await renameEntity(kind, editing.id, editing.name)
      toast('ok', 'Name updated.')
      setEditing(null)
      await reload()
    } catch (err) {
      toast('error', err.message)
    } finally {
      setBusy(false)
    }
  }

  async function remove(item) {
    setBusy(true)
    try {
      await deleteEntity(kind, item.id)
      toast('ok', `Deleted ${item.name}.`)
      setConfirm(null)
      await reload()
    } catch (err) {
      toast('error', err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <PageHeader
        title="Manage"
        subtitle={`Rename, deactivate or reactivate ${kind.plural}.${isAdmin ? ' You can also delete them.' : ' Only the administrator can delete.'}`}
      >
        <Segmented
          label="List"
          value={kind.id}
          onChange={(id) => setKind(KINDS[id])}
          className="w-full sm:w-auto"
          options={[
            { value: 'student', label: KINDS.student.tab, icon: GraduationCap },
            { value: 'lab', label: KINDS.lab.tab, icon: Monitor },
          ]}
        />
      </PageHeader>

      <div className="mb-4 flex flex-col gap-3 lg:flex-row">
        <label className="relative block flex-1">
          <span className="sr-only">Search</span>
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={`Search ${kind.plural}`}
            className="min-h-12 w-full rounded-full border-0 bg-black/[0.06] pl-11 pr-4 placeholder:text-slate-500 focus:bg-white focus:ring-2 focus:ring-neutral-900 dark:bg-white/10 dark:focus:bg-white/15 dark:focus:ring-white"
          />
        </label>
        <Segmented
          label="Show"
          value={status}
          onChange={setStatus}
          options={[
            { value: 'all', label: `All ${items ? counts.all : ''}`.trim() },
            { value: 'active', label: `Active ${items ? counts.active : ''}`.trim() },
            { value: 'inactive', label: `Inactive ${items ? counts.inactive : ''}`.trim() },
          ]}
        />
        <SortSelect value={sort} onChange={setSort} options={SORTS} className="w-full lg:w-48" />
      </div>

      {items && items.length === 0 ? (
        <EmptyState icon={kind.id === 'lab' ? Monitor : GraduationCap} title={`No ${kind.plural} yet`}>
          Import the Excel file or add a name in the <a href="#import" className="font-semibold text-indigo-600 underline dark:text-indigo-400">Import</a> tab.
        </EmptyState>
      ) : (
        <Card className="px-4 py-1 sm:px-5">
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {!items && [0, 1, 2, 3].map((i) => <li key={i} className="py-3"><div className="skeleton h-11" /></li>)}
            {items && rows.length === 0 && (
              <li className="py-10 text-center text-sm text-slate-500">
                {q.trim() ? <>Nothing matches “{q}”.</> : status === 'inactive' ? 'No inactive names. Everyone is active.' : 'Nothing to show for this filter.'}
              </li>
            )}
            {paging.pageItems.map((item) => (
              <li key={item.id} className="py-3">
                {editing?.id === item.id ? (
                  <form onSubmit={saveName} className="flex items-center gap-2">
                    <input
                      autoFocus
                      aria-label={`New name for ${item.name}`}
                      className={inputCls}
                      maxLength={80}
                      required
                      value={editing.name}
                      onChange={(e) => setEditing({ id: item.id, name: e.target.value })}
                      onKeyDown={(e) => e.key === 'Escape' && setEditing(null)}
                    />
                    <Button loading={busy} aria-label="Save name"><Check className="size-4" aria-hidden="true" /></Button>
                    <Button type="button" variant="secondary" onClick={() => setEditing(null)} aria-label="Cancel"><X className="size-4" aria-hidden="true" /></Button>
                  </form>
                ) : (
                  <div className="flex items-center gap-3">
                    {kind.id === 'lab' ? (
                      <span aria-hidden="true" className={cx('grid size-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-sky-500 to-indigo-500 text-white', !item.active && 'opacity-40 grayscale')}><Monitor className="size-5" /></span>
                    ) : (
                      <Avatar name={item.name} className={cx(!item.active && 'opacity-40 grayscale')} />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className={cx('block truncate font-semibold', !item.active && 'text-slate-400 line-through dark:text-slate-500')}>{item.name}</span>
                      <span className={cx('text-xs', item.active ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400')}>
                        {item.active ? 'Active' : 'Inactive · hidden from scoring and the leaderboard'}
                      </span>
                    </span>
                    <Switch
                      checked={item.active}
                      disabled={switching === item.id}
                      onChange={() => toggle(item)}
                      label={`${item.active ? 'Deactivate' : 'Reactivate'} ${item.name}`}
                    />
                    <button type="button" onClick={() => (setConfirm(null), setEditing({ id: item.id, name: item.name }))} aria-label={`Edit ${item.name}`} className="grid size-10 place-items-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
                      <Pencil className="size-4" />
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => (setEditing(null), setConfirm(confirm === item.id ? null : item.id))}
                        aria-label={`Delete ${item.name}`}
                        aria-expanded={confirm === item.id}
                        className="grid size-10 place-items-center rounded-xl text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </div>
                )}

                {confirm === item.id && (
                  <div role="alert" className="mt-3 rounded-xl bg-rose-50 p-3.5 text-sm text-rose-900 dark:bg-rose-950/50 dark:text-rose-200">
                    <p className="font-semibold">Delete “{item.name}”?</p>
                    <p className="mt-1">This also deletes every score recorded for them and cannot be undone. To just hide the name, switch it off instead.</p>
                    <div className="mt-3 flex gap-2">
                      <Button size="sm" loading={busy} onClick={() => remove(item)} className="!bg-rose-600 hover:!bg-rose-500">Yes, delete</Button>
                      <Button size="sm" variant="secondary" onClick={() => setConfirm(null)}>Keep</Button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Pager paging={paging} total={rows.length} />
    </div>
  )
}

export default function Manage() {
  return <Gate>{() => <ManageLists />}</Gate>
}
