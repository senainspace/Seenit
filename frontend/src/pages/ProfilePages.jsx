import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, Outlet, useLocation, useOutletContext } from 'react-router-dom'
import { api, fmtDate } from '../api.js'
import { useAuth } from '../auth.jsx'
import {
  BackLink, Empty, ErrorBox, Loading, Poster, ProgressBar, SectionTitle, StaticStars, SubNav, TypeBadge,
} from '../components/ui.jsx'

/* ================= layout: /profile/* ================= */

export function ProfileLayout() {
  const { user } = useAuth()
  const location = useLocation()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      setData(await api('/profile'))
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    if (user) load()
  }, [user, load])

  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />

  const isOverview = location.pathname.replace(/\/$/, '') === '/profile'
  const avgGiven = data && data.reviews.length
    ? (data.reviews.reduce((s, r) => s + r.rating, 0) / data.reviews.length).toFixed(1)
    : '–'

  return (
    <div className="page">
      {isOverview ? <BackLink to="/">Back to search</BackLink> : <BackLink to="/profile">Back to profile overview</BackLink>}
      {!data && !error && <Loading text="Loading your profile…" />}
      <ErrorBox message={error} onRetry={load} />
      {data && (
        <>
          <section className="profile-band">
            <span className="avatar avatar-lg">{data.user.username[0].toUpperCase()}</span>
            <div className="identity">
              <h1>{data.user.username}</h1>
              <p>{data.user.role === 'admin' ? 'Administrator' : 'Member'} · joined {fmtDate(data.user.joinDate)}</p>
            </div>
            <div className="stats">
              <b>{data.reviews.length}<small>Reviews</small></b>
              <b>{data.watchlist.length}<small>Watchlist</small></b>
              <b>{data.series.length}<small>Series</small></b>
              <b>{avgGiven}<small>Avg rating</small></b>
            </div>
          </section>
          <SubNav
            label="Profile sections"
            items={[
              { to: '/profile', label: 'Overview', end: true },
              { to: '/profile/reviews', label: 'Reviews', count: data.reviews.length },
              { to: '/profile/watchlist', label: 'Watchlist', count: data.watchlist.length },
              { to: '/profile/progress', label: 'Series progress', count: data.series.length },
            ]}
          />
          <Outlet context={{ data, reload: load }} />
        </>
      )}
    </div>
  )
}

/* ================= pieces ================= */

function ReviewRow({ r }) {
  return (
    <Link to={`/title/${r.contentId}`} className="review-row">
      <Poster url={r.posterUrl} title={r.title} className="row-thumb" />
      <div>
        <span className="review-date">
          {r.watchDate ? `Watched ${fmtDate(r.watchDate)}` : `Reviewed ${fmtDate(r.createdAt)}`}
        </span>
        <h2>{r.title} <TypeBadge type={r.type} /></h2>
        <StaticStars value={r.rating} />
        {r.reviewText && <p>{r.reviewText}</p>}
        <small>Open title ›</small>
      </div>
    </Link>
  )
}

function ProgressRow({ s }) {
  return (
    <Link to={`/title/${s.id}/episodes`} className="review-row">
      <Poster url={s.posterUrl} title={s.title} className="row-thumb" />
      <div>
        <h2>{s.title}</h2>
        <ProgressBar watched={s.watched} total={s.total} />
        <p className="next-line">
          {s.nextSeason
            ? <>Next up: <b>S{s.nextSeason}E{s.nextEpisode}</b>{s.nextTitle ? ` – ${s.nextTitle}` : ''}</>
            : '🎉 Completed – every episode watched'}
        </p>
        <small>Continue watching ›</small>
      </div>
    </Link>
  )
}

/* ================= /profile ================= */

export function ProfileOverview() {
  const { data } = useOutletContext()
  const u = data.user
  return (
    <div className="subpage">
      <div className="overview-grid">
        <div className="panel">
          <h2>Account</h2>
          <dl className="details">
            <dt>Username</dt><dd>{u.username}</dd>
            <dt>Email</dt><dd>{u.email}</dd>
            <dt>Role</dt><dd>{u.role === 'admin' ? 'Administrator' : 'Member'}</dd>
            <dt>Joined</dt><dd>{fmtDate(u.joinDate)}</dd>
          </dl>
        </div>
        <div className="panel">
          <h2>Quick links</h2>
          <div className="quick-links">
            <Link to="/profile/reviews">★ My reviews <span>{data.reviews.length}</span></Link>
            <Link to="/profile/watchlist">＋ Watchlist <span>{data.watchlist.length}</span></Link>
            <Link to="/profile/progress">▶ Series progress <span>{data.series.length}</span></Link>
            <Link to="/">⌕ Find something to watch</Link>
          </div>
        </div>
      </div>

      <SectionTitle title="Continue watching" />
      <div className="review-list">
        {data.series.length === 0
          ? <Empty>Mark an episode as watched on a series page to see it here.</Empty>
          : data.series.slice(0, 2).map((s) => <ProgressRow key={s.id} s={s} />)}
        {data.series.length > 2 && <Link className="btn btn-ghost" to="/profile/progress">See all {data.series.length} series ›</Link>}
      </div>

      <SectionTitle title="Recent reviews" />
      <div className="review-list">
        {data.reviews.length === 0
          ? <Empty>You haven't reviewed anything yet. <Link to="/">Find something to rate</Link></Empty>
          : data.reviews.slice(0, 2).map((r) => <ReviewRow key={r.reviewId} r={r} />)}
        {data.reviews.length > 2 && <Link className="btn btn-ghost" to="/profile/reviews">See all {data.reviews.length} review{data.reviews.length === 1 ? '' : 's'} ›</Link>}
      </div>
    </div>
  )
}

/* ================= /profile/reviews ================= */

export function ProfileReviews() {
  const { data } = useOutletContext()
  return (
    <div className="subpage review-list">
      {data.reviews.length === 0 && <Empty>You haven't reviewed anything yet. <Link to="/">Find something to rate</Link></Empty>}
      {data.reviews.map((r) => <ReviewRow key={r.reviewId} r={r} />)}
    </div>
  )
}

/* ================= /profile/watchlist ================= */

export function ProfileWatchlist() {
  const { data, reload } = useOutletContext()
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')

  async function remove(id) {
    setBusy(id)
    setError('')
    try {
      await api(`/watchlist/${id}`, { method: 'DELETE' })
      await reload()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="subpage">
      <ErrorBox message={error} />
      {data.watchlist.length === 0 ? (
        <Empty>Your watchlist is empty. <Link to="/">Browse titles</Link></Empty>
      ) : (
        <div className="poster-grid">
          {data.watchlist.map((w) => (
            <div className="poster-wrap" key={w.id}>
              <Link to={`/title/${w.id}`} className="poster-card">
                <div className="poster-frame">
                  <Poster url={w.posterUrl} title={w.title} />
                  <span className="poster-platform">{w.platform}</span>
                </div>
                <span className="poster-name" title={w.title}>{w.title}</span>
                <div className="poster-meta"><span>{w.year}</span><span>added {fmtDate(w.addedDate)}</span></div>
              </Link>
              <button className="remove" disabled={busy === w.id} onClick={() => remove(w.id)}>Remove</button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/* ================= /profile/progress ================= */

export function ProfileProgress() {
  const { data } = useOutletContext()
  return (
    <div className="subpage review-list">
      {data.series.length === 0 && <Empty>Mark an episode as watched on a series page to see your progress here.</Empty>}
      {data.series.map((s) => <ProgressRow key={s.id} s={s} />)}
    </div>
  )
}
