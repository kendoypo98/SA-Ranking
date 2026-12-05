import { useEffect, useRef, useState } from 'react'
import { HelpCircle, Info, Loader2, Trash2, TriangleAlert } from 'lucide-react'
import { settle, useSwal } from './swal.js'
import { cx } from './ui.jsx'

// Each kind: the tint of the round icon, its soft glow ring, and the colour of the confirm button.
const TONES = {
  success: { disc: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400', ring: 'bg-emerald-400/40' },
  error: { disc: 'bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400', ring: 'bg-rose-400/40' },
  warning: { disc: 'bg-amber-100 text-amber-600 dark:bg-amber-500/20 dark:text-amber-400', ring: 'bg-amber-400/40' },
  danger: { disc: 'bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400', ring: 'bg-rose-400/40', danger: true },
  info: { disc: 'bg-sky-100 text-sky-600 dark:bg-sky-500/20 dark:text-sky-400', ring: 'bg-sky-400/40' },
  question: { disc: 'bg-indigo-100 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300', ring: 'bg-indigo-400/40' },
}

/** The animated round icon: check and cross draw themselves, the others pop (warning and delete also wobble). */
function SwalIcon({ kind }) {
  const t = TONES[kind] ?? TONES.info
  const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 3.2, strokeLinecap: 'round', strokeLinejoin: 'round' }
  return (
    <div className="relative mx-auto grid size-[76px] place-items-center" aria-hidden="true" data-icon={kind}>
      <span className={cx('swal-ring absolute inset-0 rounded-full', t.ring)} />
      <span className={cx('swal-icon-pop relative grid size-full place-items-center rounded-full', t.disc)}>
        {kind === 'success' && (
          <svg viewBox="0 0 52 52" className="size-10">
            <path {...stroke} className="swal-draw" pathLength="1" d="M14 27l8 8 16-17" />
          </svg>
        )}
        {kind === 'error' && (
          <svg viewBox="0 0 52 52" className="swal-shake size-10">
            <path {...stroke} className="swal-draw" pathLength="1" d="M16 16l20 20" />
            <path {...stroke} className="swal-draw second" pathLength="1" d="M36 16L16 36" />
          </svg>
        )}
        {kind === 'warning' && <TriangleAlert className="swal-wobble size-9" strokeWidth={2.2} />}
        {kind === 'danger' && <Trash2 className="swal-wobble size-9" strokeWidth={2.2} />}
        {kind === 'info' && <Info className="size-9" strokeWidth={2.2} />}
        {kind === 'question' && <HelpCircle className="size-9" strokeWidth={2.2} />}
      </span>
    </div>
  )
}

/** Mounted once in the page shell: shows whichever pop-up is next in the queue. */
export function SwalHost() {
  const cur = useSwal()
  return cur ? <SwalDialog key={cur.id} o={cur} /> : null
}

function SwalDialog({ o }) {
  const ref = useRef(null)
  const done = useRef(false)
  const [closing, setClosing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [typed, setTyped] = useState('')
  const phraseOk = !o.confirmPhrase || typed.trim().toLowerCase() === o.confirmPhrase.trim().toLowerCase()
  const tone = TONES[o.icon] ?? TONES.info

  // Plays the exit animation, THEN reports the result (and the next queued pop-up opens).
  function finish(result) {
    if (done.current) return
    done.current = true
    setClosing(true)
    setTimeout(() => settle(result), 190)
  }
  const dismiss = (how) => !busy && finish({ confirmed: false, dismiss: how, value: undefined })

  async function confirm() {
    if (busy || done.current || !phraseOk) return
    if (!o.preConfirm) return finish({ confirmed: true, dismiss: null, value: undefined })
    setBusy(true)
    setError('')
    try {
      const value = await o.preConfirm()
      setBusy(false)
      finish({ confirmed: true, dismiss: null, value })
    } catch (e) {
      setBusy(false)
      setError(e?.message || 'Something went wrong. Please try again.')
    }
  }

  useEffect(() => {
    const d = ref.current
    d.showModal()
    d.querySelector('[data-autofocus]')?.focus({ preventScroll: true })
    return () => d.open && d.close()
  }, [])
  // NOTE: as with the other dialogs, do not wire the dialog's own "close" event here: React's dev double-run closes
  // it in cleanup and that event would dismiss the pop-up straight away. Esc goes through "cancel".

  useEffect(() => {
    if (!o.timer) return
    const t = setTimeout(() => finish({ confirmed: false, dismiss: 'timer', value: undefined }), o.timer)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const confirmBtn = cx(
    'inline-flex min-h-12 min-w-32 items-center justify-center gap-2 rounded-full px-6 text-[15px] font-semibold shadow-sm transition duration-150 hover:-translate-y-0.5 active:translate-y-0 disabled:cursor-wait disabled:opacity-70',
    tone.danger
      ? 'bg-rose-600 text-white shadow-rose-600/30 hover:bg-rose-500'
      : 'bg-neutral-900 text-white hover:bg-neutral-700 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200',
  )

  return (
    <dialog
      ref={ref}
      className="swal m-auto w-[min(92vw,430px)] overflow-hidden rounded-[32px] bg-white p-0 text-center text-slate-900 shadow-2xl dark:bg-neutral-900 dark:text-slate-100"
      data-closing={closing || undefined}
      role={o.showCancel ? 'alertdialog' : 'dialog'}
      aria-labelledby="swal-title"
      aria-describedby={o.text ? 'swal-text' : undefined}
      aria-busy={busy}
      onCancel={(e) => (e.preventDefault(), o.allowEscape && dismiss('esc'))}
      onClick={(e) => e.target === ref.current && o.allowOutsideClick && dismiss('backdrop')}
    >
      <div className="px-7 pb-7 pt-9">
        <SwalIcon kind={o.icon} />
        <h2 id="swal-title" className="mt-6 text-2xl font-extrabold leading-tight tracking-tight">{o.title}</h2>
        {o.text && <p id="swal-text" className="mx-auto mt-2.5 max-w-sm text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">{o.text}</p>}
        {o.content}

        {o.confirmPhrase && (
          <label className="mt-5 block text-left">
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              Type <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono dark:bg-slate-800">{o.confirmPhrase}</span> to confirm
            </span>
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), confirm())}
              disabled={busy}
              autoComplete="off"
              spellCheck={false}
              aria-label={`Type ${o.confirmPhrase} to confirm`}
              className="mt-1.5 min-h-12 w-full rounded-2xl border-0 bg-white px-4 text-[15px] ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-rose-500 dark:bg-neutral-800 dark:ring-slate-700"
            />
          </label>
        )}

        {error && (
          <p role="alert" className="mt-5 animate-pop rounded-2xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
            {error}
          </p>
        )}

        <div className="mt-8 flex flex-col-reverse items-center justify-center gap-3 sm:flex-row">
          {o.showCancel && (
            <button
              type="button"
              onClick={() => dismiss('cancel')}
              disabled={busy}
              data-autofocus={o.focus === 'cancel' ? '' : undefined}
              className="inline-flex min-h-12 min-w-32 items-center justify-center rounded-full px-6 text-[15px] font-semibold text-slate-700 ring-1 ring-inset ring-slate-300 transition duration-150 hover:-translate-y-0.5 hover:bg-slate-50 active:translate-y-0 disabled:opacity-50 dark:text-slate-200 dark:ring-slate-700 dark:hover:bg-slate-800"
            >
              {o.cancelText}
            </button>
          )}
          <button type="button" onClick={confirm} disabled={busy || !phraseOk} data-autofocus={o.focus === 'confirm' ? '' : undefined} className={cx(confirmBtn, !phraseOk && '!cursor-not-allowed !opacity-40 hover:!translate-y-0')}>
            {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            {o.confirmText}
          </button>
        </div>
      </div>

      {o.timer > 0 && (
        <div className="h-1.5 bg-slate-100 dark:bg-white/10" aria-hidden="true">
          <div className="swal-timer h-full bg-emerald-500" style={{ animationDuration: `${o.timer}ms` }} />
        </div>
      )}
    </dialog>
  )
}
