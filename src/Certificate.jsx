import { useEffect } from 'react'
import { Printer, X } from 'lucide-react'
import Logo from './Logo.jsx'
import { SITE_NAME } from './Shell.jsx'

const ordinal = (n) => `${n}${['th', 'st', 'nd', 'rd'][(n % 100 >> 3) ^ 1 && n % 10 < 4 ? n % 10 : 0]}`
const longDate = (d) => new Date(d).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })

/** Gold corner flourish (one corner; the others are the same shape rotated). */
function Corner({ className }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <path d="M4 96V30C4 15 15 4 30 4h66" fill="none" stroke="#b8893a" strokeWidth="2.2" />
      <path d="M14 96V34C14 22 22 14 34 14h62" fill="none" stroke="#d9b36a" strokeWidth="1" />
      <circle cx="30" cy="30" r="5" fill="#b8893a" />
      <circle cx="30" cy="30" r="2" fill="#fff7e0" />
    </svg>
  )
}

/** Gold seal with ribbons. */
function Seal({ label }) {
  return (
    <svg viewBox="0 0 120 150" className="h-full w-full" role="img" aria-label="Seal">
      <defs>
        <radialGradient id="sealG" cx="35%" cy="30%">
          <stop offset="0" stopColor="#fde9a8" />
          <stop offset="0.55" stopColor="#d4a43f" />
          <stop offset="1" stopColor="#9a6d17" />
        </radialGradient>
      </defs>
      <path d="M38 78 22 140l22-10 12 18 8-62z" fill="#4f46e5" />
      <path d="M82 78 98 140l-22-10-12 18-8-62z" fill="#6366f1" />
      <g transform="translate(60 52)">
        {Array.from({ length: 24 }, (_, i) => (
          <path key={i} d="M0 -50 6 -42 -6 -42z" fill="#c8982f" transform={`rotate(${i * 15})`} />
        ))}
        <circle r="44" fill="url(#sealG)" />
        <circle r="36" fill="none" stroke="#fff7e0" strokeWidth="1.5" strokeDasharray="2 3" />
        <polygon points="0,-22 6.5,-7 22,-6 10,4 14,20 0,12 -14,20 -10,4 -22,-6 -6.5,-7" fill="#fff7e0" />
        <text y="34" textAnchor="middle" fontSize="8" fontWeight="800" fill="#fff7e0" letterSpacing="1.5">{label}</text>
      </g>
    </svg>
  )
}

/**
 * A printable certificate (A4 landscape) shown full screen. `Print` opens the browser's print dialog; only the
 * certificate prints (see index.css, ".cert-"). Sized with container units so it looks the same on screen and on paper.
 *   recipient   who it is for              title   e.g. "Best Student Assistant"
 *   percent     their evaluation rating    place   1, 2, 3 ...
 *   termName    "1st Semester 2026–2027"   issuedBy the Super Evaluator's name   date  when it was issued
 */
export default function Certificate({ recipient, title, percent, place = 1, termName, issuedBy, date = new Date(), onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [onClose])

  const heading = place === 1 ? title : `${ordinal(place)} Place · ${title}`
  return (
    <div className="cert-overlay fixed inset-0 z-[60] overflow-auto bg-slate-900/95 p-4 backdrop-blur-sm sm:p-8" role="dialog" aria-modal="true" aria-label={`Certificate for ${recipient}`}>
      <div className="cert-hide mx-auto mb-4 flex max-w-[1100px] items-center justify-between gap-3">
        <p className="text-sm font-semibold text-white/80">Certificate preview · prints on A4 landscape</p>
        <div className="flex gap-2">
          <button type="button" onClick={() => window.print()} autoFocus className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-bold text-slate-900 hover:bg-slate-100">
            <Printer className="size-4" aria-hidden="true" /> Print
          </button>
          <button type="button" onClick={onClose} aria-label="Close" className="grid size-11 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25">
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="cert-sheet mx-auto aspect-[297/210] w-full max-w-[1100px] overflow-hidden bg-[#fffdf7] text-slate-900 shadow-2xl [container-type:inline-size]">
        <div className="relative size-full p-[2.2cqw]">
          <div className="absolute inset-[1.6cqw] border-[0.35cqw] border-[#b8893a]" />
          <div className="absolute inset-[2.4cqw] border-[0.12cqw] border-[#d9b36a]" />
          <Corner className="absolute left-[2cqw] top-[2cqw] w-[9cqw]" />
          <Corner className="absolute right-[2cqw] top-[2cqw] w-[9cqw] rotate-90" />
          <Corner className="absolute bottom-[2cqw] right-[2cqw] w-[9cqw] rotate-180" />
          <Corner className="absolute bottom-[2cqw] left-[2cqw] w-[9cqw] -rotate-90" />

          <div className="relative flex size-full flex-col items-center px-[9cqw] pb-[5cqw] pt-[4.6cqw] text-center">
            <div className="flex items-center gap-[1cqw]">
              <Logo className="size-[3.6cqw]" />
              <span className="text-[1.5cqw] font-bold uppercase tracking-[0.22em] text-slate-600">{SITE_NAME}</span>
            </div>
            <h1 className="mt-[1.8cqw] font-serif text-[5.6cqw] font-bold uppercase leading-none tracking-[0.12em] text-[#7a5a14]">Certificate</h1>
            <p className="mt-[0.6cqw] text-[1.7cqw] font-semibold uppercase tracking-[0.5em] text-[#b8893a]">of Recognition</p>

            <p className="mt-[2.4cqw] text-[1.55cqw] italic text-slate-600">This certificate is proudly presented to</p>
            <p className="mt-[0.8cqw] w-full border-b-[0.15cqw] border-[#d9b36a] pb-[0.6cqw] font-serif text-[5cqw] font-bold italic leading-tight text-slate-900">{recipient}</p>

            <p className="mt-[1.8cqw] text-[1.55cqw] text-slate-600">in recognition of being named</p>
            <p className="mt-[0.4cqw] text-[3.2cqw] font-extrabold uppercase tracking-[0.06em] text-indigo-700">{heading}</p>
            <p className="mx-auto mt-[1.2cqw] max-w-[62cqw] text-[1.55cqw] leading-relaxed text-slate-600">
              for outstanding performance and dedication, earning an evaluation rating of{' '}
              <strong className="text-slate-900">{Number(percent).toFixed(2).replace(/\.?0+$/, '')}%</strong> during the <strong className="text-slate-900">{termName}</strong>.
            </p>

            <div className="mt-auto flex w-full items-end justify-between">
              <div className="w-[24cqw] text-center">
                <p className="border-b-[0.12cqw] border-slate-400 pb-[0.5cqw] text-[1.7cqw] font-semibold">{longDate(date)}</p>
                <p className="mt-[0.5cqw] text-[1.2cqw] uppercase tracking-[0.2em] text-slate-500">Date issued</p>
              </div>
              <div className="h-[13cqw] w-[10.4cqw] -translate-y-[1cqw]">
                <Seal label={place === 1 ? 'BEST' : `TOP ${place}`} />
              </div>
              <div className="w-[24cqw] text-center">
                <p className="border-b-[0.12cqw] border-slate-400 pb-[0.5cqw] font-serif text-[1.9cqw] font-semibold italic">{issuedBy || ' '}</p>
                <p className="mt-[0.5cqw] text-[1.2cqw] uppercase tracking-[0.2em] text-slate-500">Super Evaluator</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
