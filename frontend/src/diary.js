import { fmtDate } from './api.js'
import { locale, placeName, plural, tx } from './i18n.js'

/** "Watched 26 Dec 2026 · Cinema" */
export const watchLine = (r) =>
  (r.watchDate ? tx('Watched {0}', fmtDate(r.watchDate)) : tx('No watch date')) + (r.watchPlace ? ` · ${placeName(r.watchPlace)}` : '')

/** Heading above the messages of one day: "Today", "Yesterday" or "Thu 24 Dec" (with the year when it is another one). */
export function chatDay(value, now = new Date()) {
  const d = new Date(value)
  const days = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5)
  if (days === 0) return tx('Today')
  if (days === 1) return tx('Yesterday')
  const year = d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }
  return d.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short', ...year }).replace(',', '')
}

/** 45 -> "45 min", 320 -> "5 h 20 min", 4560 -> "3 days 4 h" */
export function duration(minutes) {
  if (minutes < 60) return tx('{0} min', minutes)
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return minutes % 60 ? tx('{0} h {1} min', hours, minutes % 60) : tx('{0} h', hours)
  const days = Math.floor(hours / 24)
  const text = plural(days, 'day')
  return hours % 24 ? `${text} ${tx('{0} h', hours % 24)}` : text
}

export const dayOf = (r) => r.watchDate.slice(0, 10)

// The diary only holds titles with a known watch date.
export const byWatchDate = (reviews) => reviews.filter((r) => r.watchDate).sort((a, b) => dayOf(b).localeCompare(dayOf(a)))

// [{ month: 'December 2026', entries: [...] }], keeping the given order
export function groupByMonth(reviews) {
  const groups = []
  for (const r of reviews) {
    const [y, m] = dayOf(r).split('-').map(Number)
    const month = new Date(y, m - 1, 1).toLocaleDateString(locale, { month: 'long', year: 'numeric' })
    if (groups.at(-1)?.month !== month) groups.push({ month, entries: [] })
    groups.at(-1).entries.push(r)
  }
  return groups
}
