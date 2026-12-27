import { locale, tx, txServer } from './i18n.js'

// One small fetch helper: adds the token, parses JSON and turns {error} into an Error.
// Empty = same address (Vite proxy). Set VITE_API_URL when the API runs elsewhere, e.g. for GitHub Pages.
const API_URL = (import.meta.env?.VITE_API_URL || '').replace(/\/+$/, '')
const TOKEN_KEY = 'seenit_token'
const USER_KEY = 'seenit_user'

export function getToken() {
  return localStorage.getItem(TOKEN_KEY)
}

export function getStoredUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY))
  } catch {
    return null
  }
}

export function storeToken(token) {
  localStorage.setItem(TOKEN_KEY, token)
}

export function storeUser(user) {
  localStorage.setItem(USER_KEY, JSON.stringify(user))
}

export function storeSession(token, user) {
  storeToken(token)
  storeUser(user)
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
}

export async function api(path, { method = 'GET', body } = {}) {
  const headers = {}
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  const isFile = body instanceof Blob
  if (body !== undefined) headers['Content-Type'] = isFile ? body.type : 'application/json'

  let res
  try {
    res = await fetch(`${API_URL}/api${path}`, {
      method,
      headers,
      body: body === undefined || isFile ? body : JSON.stringify(body),
    })
  } catch {
    throw new Error(tx('Cannot reach the server. Is the API running?'))
  }

  const text = await res.text()
  let data = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = null
    }
  }

  if (!res.ok) {
    if (res.status === 401 && token && path !== '/login') {
      // token expired or invalid -> log out everywhere
      clearSession()
      window.dispatchEvent(new Event('seenit-logout'))
    }
    let message = data?.error && txServer(data.error)
    if (!message) {
      message = res.status >= 500
        ? tx('Cannot reach the server. Is the API running?')
        : tx('Request failed ({0})', res.status)
    }
    const err = new Error(message)
    err.status = res.status
    throw err
  }
  return data
}

export const avatarUrl = (username, version) => `${API_URL}/api/users/${encodeURIComponent(username)}/avatar?v=${version}`

export function qs(params) {
  const s = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') s.set(k, v)
  })
  const str = s.toString()
  return str ? `?${str}` : ''
}

export function fmtDate(value) {
  if (!value) return ''
  const d = new Date(String(value).length <= 10 ? `${value}T00:00:00` : value)
  if (isNaN(d)) return String(value).slice(0, 10)
  return d.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })
}

// "Fri 25 Dec", for days close to today
export function fmtDay(value) {
  return new Date(`${value}T00:00:00`).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '')
}

// under a film in the cinema row: "Opens Sun 27 Dec", "New · 24 Dec" in its first week, then "Since 18 Dec"
export function fmtCinemaDay(value, now = new Date()) {
  const opens = new Date(`${value}T00:00:00`)
  if (opens > now) return tx('Opens {0}', fmtDay(value))
  const day = opens.toLocaleDateString(locale, { day: 'numeric', month: 'short' })
  return now - opens < 7 * 24 * 3600e3 ? tx('New · {0}', day) : tx('Since {0}', day)
}

// under a friend's name: "Online" or "Last seen 24 Dec, 20:12"
export const seenLine = ({ online, lastSeenAt }) => (online ? tx('Online') : lastSeenAt ? tx('Last seen {0}', fmtRecent(lastSeenAt)) : '')

export function fmtDateTime(value) {
  if (!value) return ''
  const d = new Date(value)
  if (isNaN(d)) return String(value)
  return d.toLocaleString(locale, {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  })
}

// "20:12" today, "24 Dec, 20:12" this year, "24 Dec 2025" before that
export function fmtRecent(value) {
  const d = new Date(value)
  if (!value || isNaN(d)) return ''
  const now = new Date()
  if (d.getFullYear() !== now.getFullYear()) return fmtDate(value)
  const time = d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
  if (d.toDateString() === now.toDateString()) return time
  return `${d.toLocaleDateString(locale, { day: 'numeric', month: 'short' })}, ${time}`
}

export function today() {
  const d = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
export const coverUrl = (username, version) => `${API_URL}/api/users/${encodeURIComponent(username)}/cover?v=${version}`
