import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, Check, FileSpreadsheet, GraduationCap, Monitor, Plus, UploadCloud } from 'lucide-react'
import { KIND_LIST } from '../criteria.js'
import { addEntity, cleanName, importNames, listEntities } from '../api.js'
import { readWorkbook } from '../importXlsx.js'
import { swal } from '../swal.js'
import { Button, Card, Field, Notice, PageHeader, cx, inputCls } from '../ui.jsx'
import Gate from './Gate.jsx'

const ICON = { student: GraduationCap, lab: Monitor }
const PLACEHOLDER = /^laboratory\s*\d+$/i // the template ships with "Laboratory 1" ... "Laboratory 6"
const key = (s) => cleanName(s).toLowerCase()

/** Names that are neither repeated within the sheet nor already on the list. */
function freshNames(names, existingNames) {
  const known = new Set(existingNames.map(key))
  const seen = new Set()
  return names.filter((n) => {
    const k = key(n)
    if (seen.has(k)) return false
    seen.add(k)
    return !known.has(k)
  })
}

function Preview({ kind, names, existing, checked, onToggle }) {
  const Icon = ICON[kind.id]
  const known = new Set(existing.map(key))
  const seen = new Set()
  const rows = names.map((n) => {
    const k = key(n)
    const dup = seen.has(k)
    seen.add(k)
    return { name: n, status: dup ? 'dup' : known.has(k) ? 'have' : 'new' }
  })
  const fresh = rows.filter((r) => r.status === 'new')
  const placeholders = kind.id === 'lab' && fresh.some((r) => PLACEHOLDER.test(r.name))

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-bold">{kind.title}</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {names.length === 0 ? 'No names found in this sheet.' : `${fresh.length} new · ${rows.length - fresh.length} already listed or repeated`}
          </p>
        </div>
        {fresh.length > 0 && (
          <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={checked} onChange={onToggle} className="size-5 accent-indigo-600" />
            Import
          </label>
        )}
      </div>

      {placeholders && (
        <div className="mt-3 flex gap-2.5 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>
            These look like the template’s placeholder names (“Laboratory 1”…). Replace them with the real laboratory names in the Excel
            file first, or uncheck this sheet and add the laboratories by name below.
          </p>
        </div>
      )}

      {rows.length > 0 && (
        <ul className="mt-4 max-h-72 divide-y divide-slate-100 overflow-auto rounded-xl ring-1 ring-slate-200 dark:divide-slate-800 dark:ring-slate-800">
          {rows.map((r, i) => (
            <li key={i} className="flex items-center gap-3 px-3.5 py-2.5 text-sm">
              <span className="w-6 text-right text-xs tabular-nums text-slate-400">{i + 1}</span>
              <span className={cx('min-w-0 flex-1 truncate', r.status !== 'new' && 'text-slate-400 line-through dark:text-slate-500')}>{r.name}</span>
              <span
                className={cx(
                  'rounded-full px-2 py-0.5 text-xs font-bold',
                  r.status === 'new' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
                )}
              >
                {r.status === 'new' ? 'New' : r.status === 'have' ? 'On the list' : 'Repeated'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function AddOne({ kind, onAdded }) {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    try {
      await addEntity(kind, name)
      const added = cleanName(name)
      setName('')
      onAdded()
      swal.success({ title: 'Added', text: `${added} is now in the list.` })
    } catch (err) {
      swal.error({ title: 'Could not add the name', text: err.message })
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <Field label={`Add a ${kind.singular}`} className="flex-1">
        <input className={inputCls} type="text" maxLength={80} required autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} placeholder={kind.id === 'lab' ? 'e.g. Computer Laboratory 1' : 'e.g. DELA CRUZ, JUAN'} />
      </Field>
      <Button loading={busy} className="sm:w-28"><Plus className="size-4" aria-hidden="true" />Add</Button>
    </form>
  )
}


function ImportTool() {
  const [counts, setCounts] = useState(null)
  const [existing, setExisting] = useState({ student: [], lab: [] })
  const [parsed, setParsed] = useState(null) // { fileName, student: [], lab: [] }
  const [use, setUse] = useState({ student: true, lab: true })
  const [error, setError] = useState(null)
  const [reading, setReading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState(false)
  const input = useRef(null)

  const refresh = useCallback(async () => {
    try {
      const [student, lab] = await Promise.all(KIND_LIST.map((k) => listEntities(k)))
      setExisting({ student: student.map((e) => e.name), lab: lab.map((e) => e.name) })
      setCounts({ student: student.length, lab: lab.length })
    } catch (e) {
      setError(e.message)
    }
  }, [])
  useEffect(() => { refresh() }, [refresh])

  async function pick(file) {
    setError(null)
    setParsed(null)
    setReading(true)
    try {
      const data = await readWorkbook(file)
      await refresh()
      setParsed({ fileName: file.name, ...data })
      setUse({ student: true, lab: true })
    } catch (e) {
      setError(e.message)
    } finally {
      setReading(false)
      if (input.current) input.current.value = ''
    }
  }

  const fresh = (id) => (parsed ? freshNames(parsed[id], existing[id]).length : 0)
  const total = KIND_LIST.reduce((s, k) => s + (use[k.id] ? fresh(k.id) : 0), 0)

  async function run() {
    setBusy(true)
    setError(null)
    try {
      const done = []
      for (const k of KIND_LIST) {
        if (!use[k.id] || fresh(k.id) === 0) continue
        const r = await importNames(k, parsed[k.id])
        done.push(`${r.added} ${r.added === 1 ? k.singular : k.plural}`)
      }
      swal.success({ title: 'Import complete', text: `Added ${done.join(' and ')}.`, timer: 2800 })
      setParsed(null)
      await refresh()
    } catch (e) {
      setError(e.message)
      await refresh()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Import" subtitle="Load student assistants and laboratories from the ITO Excel file.">
        {counts && (
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-400">
            On the list now: {counts.student} students · {counts.lab} laboratories
          </p>
        )}
      </PageHeader>

      <Card
        className={cx('border-2 border-dashed p-6 text-center transition-colors sm:p-10', drag ? 'border-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/30' : 'border-slate-300 dark:border-slate-700')}
        onDragOver={(e) => (e.preventDefault(), setDrag(true))}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDrag(false)
          pick(e.dataTransfer.files?.[0])
        }}
      >
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300">
          {reading ? <FileSpreadsheet className="size-7 animate-pulse" aria-hidden="true" /> : <UploadCloud className="size-7" aria-hidden="true" />}
        </span>
        <p className="mt-4 text-lg font-bold">{reading ? 'Reading the file…' : 'Drop the Excel file here'}</p>
        <p className="mx-auto mt-1 max-w-md text-sm text-slate-600 dark:text-slate-400">
          Use <strong>ITO_SA_Evaluation_Format.xlsx</strong>. Names are read from column B of the “Best Student Assistant” and “Best in Laboratory” sheets. The file stays in your browser.
        </p>
        <input ref={input} id="xlsx" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="peer sr-only" onChange={(e) => pick(e.target.files?.[0])} />
        <label htmlFor="xlsx" className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 text-[15px] font-semibold text-white shadow-sm shadow-indigo-600/25 hover:bg-indigo-500 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-indigo-500">
          <FileSpreadsheet className="size-4" aria-hidden="true" />
          Choose Excel file
        </label>
      </Card>

      {error && <Notice>{error}</Notice>}

      {parsed && (
        <section aria-label="Import preview" className="space-y-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-400">
            <Check className="size-4 text-emerald-500" aria-hidden="true" /> Read {parsed.fileName}
          </p>
          {KIND_LIST.map((k) => (
            <Preview key={k.id} kind={k} names={parsed[k.id]} existing={existing[k.id]} checked={use[k.id]} onToggle={() => setUse((u) => ({ ...u, [k.id]: !u[k.id] }))} />
          ))}
          <div className="flex flex-wrap items-center gap-3">
            <Button size="lg" onClick={run} disabled={total === 0} loading={busy}>
              {total === 0 ? 'Nothing new to import' : `Import ${total} new ${total === 1 ? 'name' : 'names'}`}
            </Button>
            <Button size="lg" variant="ghost" onClick={() => setParsed(null)} disabled={busy}>Cancel</Button>
          </div>
        </section>
      )}

      <Card className="space-y-6 p-5 sm:p-6">
        <div>
          <h2 className="text-lg font-bold">Add one by hand</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            To rename, deactivate or delete a name, use the <a href="#manage" className="font-semibold text-indigo-600 underline dark:text-indigo-400">Manage</a> tab.
          </p>
        </div>
        {KIND_LIST.map((k) => (
          <AddOne key={k.id} kind={k} onAdded={refresh} />
        ))}
      </Card>

    </div>
  )
}

export default function Import() {
  return <Gate>{() => <ImportTool />}</Gate>
}
