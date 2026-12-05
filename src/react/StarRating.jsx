import { Fragment } from 'react'
import { SCALE } from '../criteria.js'

// Native radio inputs give free keyboard + screen-reader support (arrow keys, grouping).
// Stars are text glyphs, 44px touch targets via CSS.
export default function StarRating({ id, label, hints, value, onChange }) {
  return (
    <fieldset className="criterion">
      <legend>{label}</legend>
      <p className="hint">
        <span>1★ {hints[1]}</span>
        <span>3★ {hints[3]}</span>
        <span>5★ {hints[5]}</span>
      </p>
      <div className="stars">
        {[1, 2, 3, 4, 5].map((n) => (
          <Fragment key={n}>
            <input
              type="radio"
              className="sr-only"
              name={id}
              id={`${id}-${n}`}
              value={n}
              checked={value === n}
              onChange={() => onChange(n)}
            />
            <label htmlFor={`${id}-${n}`} className={n <= value ? 'on' : ''}>
              <span aria-hidden="true">★</span>
              <span className="sr-only">
                {n} {n === 1 ? 'star' : 'stars'}, {SCALE[n - 1]}
              </span>
            </label>
          </Fragment>
        ))}
      </div>
      <p className="scale" aria-live="polite">
        {value ? `${value}/5 · ${SCALE[value - 1]}` : 'Not rated yet'}
      </p>
    </fieldset>
  )
}
