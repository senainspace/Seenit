// English date picker made of three selects (Day / Month / Year).
// Value is "YYYY-MM-DD" or "" (not set). Invalid days (e.g. 31 February) and future dates are blocked.
import { today } from '../api.js'
import { tx } from '../i18n.js'

const MONTHS = [
  tx('January'), tx('February'), tx('March'), tx('April'), tx('May'), tx('June'),
  tx('July'), tx('August'), tx('September'), tx('October'), tx('November'), tx('December'),
]
const pad = (n) => String(n).padStart(2, '0')
const daysIn = (y, m) => new Date(y, m, 0).getDate()

export function isFutureDate(value) {
  return !!value && value > today()
}

export default function DatePicker({ value, onChange, minYear = 1900, idPrefix = 'date' }) {
  const now = new Date()
  const ty = now.getFullYear()
  const tm = now.getMonth() + 1
  const td = now.getDate()

  const [y, m, d] = value ? value.split('-').map(Number) : [null, null, null]

  function change(part, raw) {
    if (raw === '') {
      onChange('') // "Not set"
      return
    }
    // start from the current value, or from today when nothing was set yet
    const next = value ? { y, m, d } : { y: ty, m: tm, d: td }
    next[part] = Number(raw)
    const day = Math.min(next.d, daysIn(next.y, next.m)) // e.g. 31 -> 28 for February
    onChange(`${next.y}-${pad(next.m)}-${pad(day)}`)
  }

  const shownYear = y ?? ty
  const shownMonth = m ?? tm
  const dayCount = daysIn(shownYear, shownMonth)
  const years = []
  for (let year = ty; year >= minYear; year--) years.push(year)

  return (
    <div className="date-picker">
      <div className="date-part">
        <label htmlFor={`${idPrefix}-day`}>{tx('Day')}</label>
        <select id={`${idPrefix}-day`} value={d ?? ''} onChange={(e) => change('d', e.target.value)}>
          <option value="">{tx('Not set')}</option>
          {Array.from({ length: dayCount }, (_, i) => i + 1).map((day) => (
            <option key={day} value={day} disabled={shownYear === ty && shownMonth === tm && day > td}>
              {day}
            </option>
          ))}
        </select>
      </div>
      <div className="date-part date-part-month">
        <label htmlFor={`${idPrefix}-month`}>{tx('Month')}</label>
        <select id={`${idPrefix}-month`} value={m ?? ''} onChange={(e) => change('m', e.target.value)}>
          <option value="">{tx('Not set')}</option>
          {MONTHS.map((name, i) => (
            <option key={name} value={i + 1} disabled={shownYear === ty && i + 1 > tm}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <div className="date-part">
        <label htmlFor={`${idPrefix}-year`}>{tx('Year')}</label>
        <select id={`${idPrefix}-year`} value={y ?? ''} onChange={(e) => change('y', e.target.value)}>
          <option value="">{tx('Not set')}</option>
          {years.map((year) => <option key={year} value={year}>{year}</option>)}
        </select>
      </div>
      {isFutureDate(value) && (
        <span className="field-error date-error">{tx('Watch date cannot be in the future.')}</span>
      )}
    </div>
  )
}
