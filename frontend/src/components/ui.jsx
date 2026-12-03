import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'

// Sub navigation (route based tabs). items: [{ to, label, end?, count? }]
export function SubNav({ items, label = 'Sections' }) {
  return (
    <nav className="tabs subnav" aria-label={label}>
      {items.map((it) => (
        <NavLink key={it.to} to={it.to} end={it.end} className={({ isActive }) => `tab ${isActive ? 'active' : ''}`}>
          {it.label}
          {it.count !== undefined && <span className="tab-count">{it.count}</span>}
        </NavLink>
      ))}
    </nav>
  )
}

export function BackLink({ to, children }) {
  return <Link className="back-link" to={to}>‹ {children}</Link>
}

export function EyeIcon({ size = 30 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path
        d="M3 16C7 9 11.5 6.5 16 6.5S25 9 29 16c-4 7-8.5 9.5-13 9.5S7 23 3 16z"
        fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round"
      />
      <circle cx="16" cy="16" r="5" fill="var(--accent)" />
      <circle cx="17.6" cy="14.4" r="1.6" fill="currentColor" />
    </svg>
  )
}

export function Logo() {
  return (
    <Link to="/" className="logo" aria-label="Seenit home">
      <EyeIcon />
      <span className="logo-text">
        See<span className="logo-accent">nit</span>
      </span>
    </Link>
  )
}

export function Loading({ text = 'Loading…' }) {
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
        <button className="btn btn-ghost btn-sm" onClick={onRetry}>Try again</button>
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
    // falls back to the placeholder if the image cannot be loaded (e.g. no internet in the lab)
    return <img className={`poster ${className}`} src={url} alt={`${title} poster`} loading="lazy" onError={() => setFailed(true)} />
  }
  return (
    <div className={`poster poster-placeholder ${className}`} aria-label={`${title} (no poster)`}>
      <EyeIcon size={34} />
      <span>{title}</span>
    </div>
  )
}

export function Rating({ value, count }) {
  if (value === null || value === undefined) {
    return <span className="rating rating-none">No ratings</span>
  }
  return (
    <span className="rating">
      <span className="star">★</span> {Number(value).toFixed(1)}
      {count !== undefined && <span className="muted"> ({count})</span>}
    </span>
  )
}

export function StarInput({ value, onChange }) {
  return (
    <div className="star-input" role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          type="button"
          key={n}
          role="radio"
          aria-checked={value === n}
          className={n <= value ? 'on' : ''}
          onClick={() => onChange(n)}
          title={`${n} / 5`}
        >
          ★
        </button>
      ))}
    </div>
  )
}

export function StaticStars({ value }) {
  return (
    <span className="static-stars" aria-label={`${value} out of 5`}>
      {'★★★★★'.slice(0, value)}
      <span className="dim">{'★★★★★'.slice(value)}</span>
    </span>
  )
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
        {watched} / {total} episodes
      </span>
    </div>
  )
}

export function TypeBadge({ type }) {
  return <span className={`badge badge-${type}`}>{type === 'series' ? 'Series' : 'Movie'}</span>
}
