import { useId } from 'react'

/** Site logo: a graduation cap (student assistants) with a gold star on its tassel (evaluation). */
export default function Logo({ className }) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" className={className} role="img" aria-label="Student Assistant Evaluation">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6366f1" />
          <stop offset="1" stopColor="#7c3aed" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill={`url(#${id})`} />
      <path d="M16 6 29.5 12.2 16 18.4 2.5 12.2z" fill="#fff" />
      <path d="M8.2 15.4v4.9c0 2 3.5 3.7 7.8 3.7s7.8-1.7 7.8-3.7v-4.9L16 19.6z" fill="#fff" fillOpacity=".82" />
      <path d="M27.2 13v7" stroke="#fbbf24" strokeWidth="1.5" strokeLinecap="round" />
      <polygon points="27.20,20.00 28.11,22.35 30.62,22.49 28.67,24.08 29.32,26.51 27.20,25.15 25.08,26.51 25.73,24.08 23.78,22.49 26.29,22.35" fill="#fbbf24" stroke="#fbbf24" strokeWidth=".6" strokeLinejoin="round" />
    </svg>
  )
}
