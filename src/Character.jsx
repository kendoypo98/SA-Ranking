import { useId } from 'react'

// Friendly cartoon people, generated from a name so the same person always gets the same face, hair and
// top. They are deliberately UNISEX: the app does not know anyone's gender, so every look (short or
// curly hair, beanie, cap, hoodie, tee) fits a girl or a boy equally well. No long hair, no makeup cues.
// Pure SVG (no image files), so it needs no changes to the content-security-policy.
const SKIN = ['#f8d9c2', '#f0bb94', '#dc9f72', '#b27449', '#80502f']
const HAIR = ['#2a1b14', '#4a2f1d', '#7a4a26', '#c8a165', '#1b1b1f', '#b4522b', '#2f2a52', '#8a3b2a']
const TOP = ['#f59e0b', '#38bdf8', '#8b5cf6', '#10b981', '#f43f5e', '#475569', '#1f2937', '#14b8a6']
const HATS = ['#fb923c', '#38bdf8', '#a78bfa', '#facc15', '#34d399']
const STYLES = 7

function hash(s) {
  let h = 2166136261
  for (const ch of s) {
    h ^= ch.charCodeAt(0)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}
function rng(seed) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Traits for a name; exported so cards can reuse the same pastel for a person. */
export function traits(name = '') {
  const r = rng(hash(name.trim().toLowerCase() || 'x'))
  const pick = (arr) => arr[Math.floor(r() * arr.length)]
  return {
    skin: pick(SKIN),
    hair: pick(HAIR),
    top: pick(TOP),
    hat: pick(HATS),
    style: Math.floor(r() * STYLES), // 0 crop, 1 side swoop, 2 curls, 3 beanie, 4 cap, 5 messy, 6 buzz
    glasses: r() < 0.3,
    neck: Math.floor(r() * 3), // 0 crew neck, 1 hoodie, 2 tee ring
    tint: Math.floor(r() * 6),
  }
}

/** `crop="head"` frames just the face (for round avatars); the default shows head and shoulders. */
export default function Character({ name, crop = 'bust', className }) {
  const id = useId()
  const t = traits(name)
  const shade = 'rgba(0,0,0,0.12)'
  const hairFill = `url(#${id}r)`

  return (
    <svg
      viewBox={crop === 'head' ? '18 8 64 64' : '0 0 100 110'}
      preserveAspectRatio="xMidYMax meet"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id={`${id}h`} cx="0.38" cy="0.3" r="0.85">
          <stop offset="0" stopColor="#fff" stopOpacity="0.55" />
          <stop offset="0.45" stopColor={t.skin} />
          <stop offset="1" stopColor={t.skin} />
        </radialGradient>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="0.9" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.35" />
          <stop offset="0.5" stopColor={t.top} />
          <stop offset="1" stopColor="#000" stopOpacity="0.18" />
        </linearGradient>
        <radialGradient id={`${id}r`} cx="0.35" cy="0.25" r="0.9">
          <stop offset="0" stopColor="#fff" stopOpacity="0.16" />
          <stop offset="0.6" stopColor={t.hair} />
          <stop offset="1" stopColor="#000" stopOpacity="0.2" />
        </radialGradient>
      </defs>

      {/* shoulders and neck: a relaxed, neutral fit */}
      <path d="M10 112C10 88 28 77 50 77s40 11 40 35z" fill={`url(#${id}b)`} />
      <rect x="43" y="60" width="14" height="22" rx="6" fill={t.skin} />
      <rect x="43" y="60" width="14" height="22" rx="6" fill={shade} />
      {t.neck === 0 && <path d="M40 78q10 10 20 0q-10 4-20 0z" fill={t.skin} />}
      {t.neck === 1 && (
        <g>
          <path d="M38 78q12 12 24 0l-3-3q-9 6-18 0z" fill="#000" fillOpacity="0.18" />
          <path d="M44 84v13M56 84v13" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" opacity="0.9" />
        </g>
      )}
      {t.neck === 2 && <path d="M39 77q11 11 22 0l-2.5-3q-8.5 5.5-17 0z" fill="#fff" fillOpacity="0.85" />}

      {/* ears, head */}
      <circle cx="29.5" cy="46" r="4.6" fill={t.skin} />
      <circle cx="70.5" cy="46" r="4.6" fill={t.skin} />
      <ellipse cx="50" cy="44" rx="21" ry="24" fill={`url(#${id}h)`} />

      {/* face */}
      <ellipse cx="42" cy="46" rx="3" ry="3.7" fill="#1f1720" />
      <ellipse cx="58" cy="46" rx="3" ry="3.7" fill="#1f1720" />
      <circle cx="43" cy="44.6" r="1.1" fill="#fff" />
      <circle cx="59" cy="44.6" r="1.1" fill="#fff" />
      <path d="M38 39.5q4-3 8 0M54 39.5q4-3 8 0" stroke={t.hair} strokeWidth="1.9" strokeLinecap="round" fill="none" />
      <circle cx="36" cy="54" r="3.6" fill="#ff8a7a" opacity="0.16" />
      <circle cx="64" cy="54" r="3.6" fill="#ff8a7a" opacity="0.16" />
      <ellipse cx="50" cy="52" rx="1.7" ry="1.2" fill={shade} />
      <path d="M45 58q5 4.5 10 0" stroke="#7a3b2e" strokeWidth="1.8" strokeLinecap="round" fill="none" />

      {/* hair / hats: all short, all neutral */}
      {t.style === 0 && <path d="M28 43C25 22 38 15 50 15s25 7 22 28c-5-8-13-12-22-12s-17 4-22 12z" fill={hairFill} />}
      {t.style === 1 && <path d="M27 45C23 23 36 13 52 14c14 1 23 11 21 31-3-10-9-15-19-16-10-1-19 4-27 16z" fill={hairFill} />}
      {t.style === 2 && (
        <g fill={t.hair}>
          <circle cx="33" cy="24" r="10.5" />
          <circle cx="50" cy="18" r="12.5" />
          <circle cx="67" cy="24" r="10.5" />
          <circle cx="27" cy="38" r="7.5" />
          <circle cx="73" cy="38" r="7.5" />
        </g>
      )}
      {t.style === 3 && (
        <g>
          <path d="M26 30C26 14 38 8 50 8s24 6 24 22z" fill={t.hat} />
          <path d="M26 30C26 14 38 8 50 8" fill="#fff" opacity="0.18" />
          <path d="M24.5 27h51v7q0 3.5-3.5 3.5H28q-3.5 0-3.5-3.5z" fill={t.hat} />
          <path d="M24.5 27h51v7q0 3.5-3.5 3.5H28q-3.5 0-3.5-3.5z" fill="#000" opacity="0.14" />
          <path d="M32 28v8M40 28v8M48 28v8M56 28v8M64 28v8" stroke="#000" strokeOpacity="0.12" strokeWidth="1.4" />
        </g>
      )}
      {t.style === 4 && (
        <g>
          <path d="M26 40C26 20 38 13 50 13s24 7 24 27z" fill={t.hat} />
          <path d="M26 40C26 20 38 13 50 13" fill="#fff" opacity="0.18" />
          <path d="M22 40h46q6 0 6 4H22z" fill={t.hat} />
          <path d="M22 44h52" stroke="#000" strokeOpacity="0.15" strokeWidth="1" />
        </g>
      )}
      {t.style === 5 && (
        <g fill={hairFill}>
          <path d="M28 43C25 23 38 16 50 16s25 7 22 27c-5-8-13-12-22-12s-17 4-22 12z" />
          <path d="M33 22l3-10 6 8 4-11 5 10 6-9 3 10z" />
        </g>
      )}
      {t.style === 6 && <path d="M29 41C27 26 38 20 50 20s23 6 21 21c-4-6-12-9-21-9s-17 3-21 9z" fill={hairFill} />}

      {t.glasses && (
        <g stroke="#1f1720" strokeWidth="1.6" fill="rgba(255,255,255,0.18)">
          <circle cx="42" cy="46" r="6.8" />
          <circle cx="58" cy="46" r="6.8" />
          <path d="M48.8 46h2.4" />
        </g>
      )}
    </svg>
  )
}
