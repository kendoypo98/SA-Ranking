import { useEffect, useMemo, useState } from 'react'
import { CRITERIA, COMMENT_MAX } from '../criteria.js'
import { monthOptions } from '../periods.js'
import { listActiveStudents, listMyEvaluations, saveEvaluation } from '../api.js'
import StarRating from './StarRating.jsx'

const blank = () => Object.fromEntries(CRITERIA.map((c) => [c.key, 0]))
const average = (r) => CRITERIA.reduce((s, c) => s + r[c.key], 0) / CRITERIA.length

export default function EvaluateForm({ profile }) {
  const months = useMemo(() => monthOptions(12), [])
  const [period, setPeriod] = useState(months[0].value)
  const [students, setStudents] = useState([])
  const [mine, setMine] = useState({}) // my saved evaluations by student id
  const [load, setLoad] = useState({ state: 'loading' })
  const [selected, setSelected] = useState(null)
  const [ratings, setRatings] = useState(blank())
  const [comment, setComment] = useState('')
  const [saving, setSaving] = useState(false)
  const [flash, setFlash] = useState(null)

  useEffect(() => {
    let cancelled = false
    setLoad({ state: 'loading' })
    setSelected(null)
    Promise.all([listActiveStudents(), listMyEvaluations(period)])
      .then(([s, m]) => {
        if (cancelled) return
        setStudents(s)
        setMine(m)
        setLoad({ state: 'ready' })
      })
      .catch((e) => !cancelled && setLoad({ state: 'error', message: e.message }))
    return () => {
      cancelled = true
    }
  }, [period])

  const done = students.filter((s) => mine[s.id]).length

  function open(student) {
    const prev = mine[student.id]
    setRatings(prev ? Object.fromEntries(CRITERIA.map((c) => [c.key, prev[c.key]])) : blank())
    setComment(prev?.comment ?? '')
    setFlash(null)
    setSelected(student)
    window.scrollTo({ top: 0 })
  }

  const rated = CRITERIA.filter((c) => ratings[c.key] > 0).length
  const complete = rated === CRITERIA.length

  async function submit(e) {
    e.preventDefault()
    if (!complete || saving) return
    setSaving(true)
    setFlash(null)
    try {
      const row = await saveEvaluation({ studentId: selected.id, period, ratings, comment })
      setMine((m) => ({ ...m, [selected.id]: row }))
      setFlash({ kind: 'ok', text: `Saved rating for ${selected.full_name}.` })
      setSelected(null)
    } catch (err) {
      setFlash({ kind: 'error', text: err.message })
    } finally {
      setSaving(false)
    }
  }

  const monthPicker = (
    <label className="field inline">
      <span>Month</span>
      <select value={period} onChange={(e) => setPeriod(e.target.value)}>
        {months.map((m) => (
          <option key={m.value} value={m.value}>{m.label}</option>
        ))}
      </select>
    </label>
  )

  if (selected) {
    return (
      <form className="eval" onSubmit={submit}>
        <button type="button" className="btn link back" onClick={() => setSelected(null)}>← All students</button>
        <h2>{selected.full_name}</h2>
        <p className="muted">
          {months.find((m) => m.value === period)?.label} · {mine[selected.id] ? 'Updating your earlier rating' : 'New rating'}
        </p>

        {CRITERIA.map((c) => (
          <StarRating
            key={c.key}
            id={`c-${c.key}`}
            label={c.label}
            hints={c.hints}
            value={ratings[c.key]}
            onChange={(v) => setRatings((r) => ({ ...r, [c.key]: v }))}
          />
        ))}

        <label className="field">
          <span>Notes (optional, private to administrators)</span>
          <textarea rows={3} maxLength={COMMENT_MAX} value={comment} onChange={(e) => setComment(e.target.value)} />
          <small className="muted">{comment.length}/{COMMENT_MAX}</small>
        </label>

        {flash && <p className={`notice ${flash.kind}`} role="alert">{flash.text}</p>}

        <div className="savebar">
          <div className="avg" aria-live="polite">
            <strong>{complete ? average(ratings).toFixed(2) : '–'}</strong>
            <span>{rated}/{CRITERIA.length} rated</span>
          </div>
          <button className="btn primary" disabled={!complete || saving}>
            {saving ? 'Saving…' : mine[selected.id] ? 'Update rating' : 'Save rating'}
          </button>
        </div>
      </form>
    )
  }

  return (
    <div>
      <div className="row between">
        <div>
          <h2>Hello{profile?.full_name ? `, ${profile.full_name}` : ''}</h2>
          <p className="muted">
            {load.state === 'ready' ? `${done} of ${students.length} students rated` : 'Tap a student to rate them.'}
          </p>
        </div>
        {monthPicker}
      </div>

      {flash && <p className={`notice ${flash.kind}`} role="status">{flash.text}</p>}
      {load.state === 'loading' && <p className="muted">Loading…</p>}
      {load.state === 'error' && <p className="notice error" role="alert">{load.message}</p>}
      {load.state === 'ready' && students.length === 0 && (
        <p className="card muted">No students yet. Ask an administrator to add the student assistants.</p>
      )}

      <ul className="studentlist">
        {students.map((s) => (
          <li key={s.id}>
            <button type="button" className="student" onClick={() => open(s)}>
              <span className="avatar" aria-hidden="true">{s.full_name.trim().charAt(0).toUpperCase()}</span>
              <span className="sname">{s.full_name}</span>
              <span className={`pill ${mine[s.id] ? 'done' : ''}`}>{mine[s.id] ? '✓ Rated' : 'To rate'}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
