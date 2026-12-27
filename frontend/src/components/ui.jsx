import { useEffect, useId, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { avatarUrl } from '../api.js'
import { starsAt } from '../stars.js'
import { goBack } from '../trail.js'
import { tx } from '../i18n.js'

// Sub navigation (route based tabs). items: [{ to, label, end?, count? }]
// A tab replaces the one before it in the history, so Back leaves the page instead of walking through its tabs.
export function SubNav({ items, label = tx('Sections') }) {
  const nav = useRef(null)
  const { pathname } = useLocation()
  // counts arrive later and widen the tabs
  const counts = items.map((it) => it.count).join()
  // on phones the row scrolls sideways: keep the current tab in view
  useEffect(() => {
    const tab = nav.current.querySelector('.active')
    if (tab) nav.current.scrollLeft = tab.offsetLeft - nav.current.offsetLeft - (nav.current.clientWidth - tab.offsetWidth) / 2
  }, [pathname, counts])
  return (
    <nav ref={nav} className="tabs subnav" aria-label={label}>
      {items.map((it) => (
        <NavLink key={it.to} to={it.to} end={it.end} replace className={({ isActive }) => `tab ${isActive ? 'active' : ''} ${it.phoneOnly ? 'phone-only' : ''}`}>
          {it.label}
          {it.count !== undefined && <span className="tab-count">{it.count}</span>}
        </NavLink>
      ))}
    </nav>
  )
}

export const userPath = (username) => `/u/${encodeURIComponent(username)}`

// version: avatarVersion from the API; without a photo the first letter is shown
export function Avatar({ name, version, small = false, large = false, online = false }) {
  const [failed, setFailed] = useState(null)
  return (
    <span className={`avatar ${small ? 'avatar-sm' : ''} ${large ? 'avatar-lg' : ''}`} aria-hidden="true">
      {version && failed !== version
        ? <img src={avatarUrl(name, version)} alt="" onError={() => setFailed(version)} />
        : name[0].toUpperCase()}
      {online && <i className="online-dot" />}
    </span>
  )
}

/** Returns to the page the visitor came from; `to` is used when the visit started on this page. */
export function BackLink({ to, className = 'back-link', label, children }) {
  const navigate = useNavigate()
  return (
    <Link className={className} to={to} aria-label={label} onClick={(e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return // opens a new tab
      e.preventDefault()
      goBack(navigate, to)
    }}>{children || tx('‹ Back')}</Link>
  )
}

// one-colour version of the logo (public/logo.svg), for posters that are missing
export function EyeIcon({ size = 40 }) {
  return (
    <svg width={size} height={size * 0.69} viewBox="56 118 400 276" stroke="currentColor" strokeLinejoin="round" aria-hidden="true">
      <path d="M78 256C78 240 150 140 256 140S434 240 434 256 362 372 256 372 78 272 78 256z" fill="none" strokeWidth="36" />
      <path d="M305.2 256.0L207.7 312.3L207.7 199.7z" fill="currentColor" strokeWidth="30" />
    </svg>
  )
}

// public/logo.svg in the colours of the chosen theme
export function Logo() {
  const fade = useId()
  return (
    <Link to="/" className="logo" aria-label={tx('Seenit home')}>
      <svg width="32" height="22" viewBox="56 118 400 276" strokeLinejoin="round" aria-hidden="true">
        <defs>
          <linearGradient id={fade} gradientUnits="userSpaceOnUse" x1="70" y1="130" x2="440" y2="390">
            <stop offset="0" stopColor="var(--theme-light)" />
            <stop offset=".5" stopColor="var(--theme-main)" />
            <stop offset="1" stopColor="var(--theme-deep)" />
          </linearGradient>
        </defs>
        <path d="M78 256C78 240 150 140 256 140S434 240 434 256 362 372 256 372 78 272 78 256z" fill="none" stroke={`url(#${fade})`} strokeWidth="36" />
        <path d="M305.2 256.0L207.7 312.3L207.7 199.7z" fill="#fff" stroke="#fff" strokeWidth="30" />
      </svg>
      <span className="logo-text">{tx('Seenit')}</span>
    </Link>
  )
}

export function Loading({ text = tx('Loading…') }) {
  return (
    <div className="state">
      <div className="spinner" />
      <span>{text}</span>
    </div>
  )
}

export function ErrorBox({ message, onRetry }) {
  if (!message) return null
  return (
    <div className="alert alert-error" role="alert">
      <span>{message}</span>
      {onRetry && (
        <button className="btn btn-ghost btn-sm" onClick={onRetry}>{tx('Try again')}</button>
      )}
    </div>
  )
}

export function SuccessBox({ message }) {
  if (!message) return null
  return <div className="alert alert-success">{message}</div>
}

export function Empty({ children }) {
  return <div className="empty">{children}</div>
}

export function Poster({ url, title, className = '' }) {
  const [failed, setFailed] = useState(false)
  if (url && !failed) {
    // falls back to the placeholder if the image cannot be loaded (e.g. no connection)
    return <img className={`poster ${className}`} src={url} alt={tx('{0} poster', title)} loading="lazy" onError={() => setFailed(true)} />
  }
  return (
    <div className={`poster poster-placeholder ${className}`} aria-label={tx('{0} (no poster)', title)}>
      <EyeIcon />
      <span>{title}</span>
    </div>
  )
}

export function Rating({ value, count }) {
  if (value === null || value === undefined) {
    return <span className="rating rating-none">{tx('No ratings')}</span>
  }
  return (
    <span className="rating">
      <span className="star">★</span> {Number(value).toFixed(1)}
      {count !== undefined && <span className="muted"> ({count})</span>}
    </span>
  )
}

const starFill = (value) => ({ '--fill': `${value * 20}%` })

/** Click, tap or drag over the stars, in quarters. The − and + buttons and the arrow keys change it by one quarter. */
export function StarInput({ value, onChange, labelledBy }) {
  const [preview, setPreview] = useState(null) // the stars under the pointer, before it is released
  const shown = preview ?? value

  const at = (e) => {
    const box = e.currentTarget.getBoundingClientRect()
    return starsAt(e.clientX - box.left, box.width)
  }

  const step = (by) => onChange(Math.min(5, Math.max(0.25, value + by)))

  function onKeyDown(e) {
    const by = { ArrowRight: 0.25, ArrowUp: 0.25, ArrowLeft: -0.25, ArrowDown: -0.25, Home: -5, End: 5 }[e.key]
    if (by === undefined) return
    e.preventDefault()
    step(by)
  }

  return (
    <div className="star-row">
      <div
        className="star-input" style={starFill(shown)} tabIndex={0} role="slider" aria-labelledby={labelledBy}
        aria-valuemin={0.25} aria-valuemax={5} aria-valuenow={value || undefined} aria-valuetext={value ? tx('{0} out of 5 stars', value) : tx('Not rated')}
        onKeyDown={onKeyDown}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setPreview(at(e)) }}
        onPointerMove={(e) => setPreview(at(e))}
        onPointerUp={(e) => { if (e.button === 0) onChange(at(e)); setPreview(null) }}
        onPointerCancel={() => setPreview(null)}
        onPointerLeave={() => setPreview(null)}
      >
        ★★★★★
      </div>
      <div className="star-steps">
        <button type="button" aria-label={tx('A quarter star less')} disabled={value <= 0.25} onClick={() => step(-0.25)}>−</button>
        <output>{shown ? shown.toFixed(2) : '–'}</output>
        <button type="button" aria-label={tx('A quarter star more')} disabled={value >= 5} onClick={() => step(0.25)}>+</button>
      </div>
    </div>
  )
}

export function StaticStars({ value }) {
  return <span className="static-stars" style={starFill(value)} role="img" aria-label={tx('{0} out of 5', value)}>★★★★★</span>
}

export function SectionTitle({ title, action, onAction }) {
  return (
    <div className="section-title">
      <h2>{title}</h2>
      {action && <button onClick={onAction}>{action} ›</button>}
    </div>
  )
}

export function PageHeading({ eyebrow, title, subtitle, right }) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {right && <strong>{right}</strong>}
    </div>
  )
}

export function Tabs({ tabs, active, onChange, segmented = false }) {
  return (
    <div className={segmented ? 'segmented' : 'tabs'} role="tablist">
      {tabs.map((t) => (
        <button
          key={t.key}
          role="tab"
          aria-selected={active === t.key}
          className={`tab ${active === t.key ? 'active' : ''}`}
          onClick={() => onChange(t.key)}
        >
          {t.label}
          {t.count !== undefined && <span className="tab-count">{t.count}</span>}
        </button>
      ))}
    </div>
  )
}

export function ProgressBar({ watched, total }) {
  const pct = total > 0 ? Math.round((watched / total) * 100) : 0
  return (
    <div className="progress">
      <div className="progress-track">
        <div className="progress-fill" style={{ width: `${pct}%` }} />
      </div>
      <span className="progress-label">
        {tx('{0} / {1} episodes', watched, total)}
      </span>
    </div>
  )
}

export function TypeBadge({ type }) {
  return <span className={`badge badge-${type}`}>{type === 'series' ? tx('Series') : tx('Movie')}</span>
}
