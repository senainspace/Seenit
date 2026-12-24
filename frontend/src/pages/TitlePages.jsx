import { useCallback, useEffect, useState } from 'react'
import {
  Link, Navigate, Outlet, useLocation, useNavigate, useOutletContext, useParams, useSearchParams,
} from 'react-router-dom'
import { api, fmtDate, today } from '../api.js'
import { useAuth } from '../auth.jsx'
import DatePicker, { isFutureDate } from '../components/DatePicker.jsx'
import {
  Empty, ErrorBox, Loading, Poster, ProgressBar, SectionTitle, StarInput, StaticStars, SubNav, SuccessBox,
} from '../components/ui.jsx'

const loginUrl = (path) => `/login?next=${encodeURIComponent(path)}`

/* ================= layout: /title/:id/* ================= */

export function TitleLayout() {
  const { id } = useParams()
  const { user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [title, setTitle] = useState(null)
  const [error, setError] = useState('')
  const [wlBusy, setWlBusy] = useState(false)
  const [wlError, setWlError] = useState('')

  const load = useCallback(async () => {
    try {
      setTitle(await api(`/content/${id}`))
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }, [id])

  useEffect(() => {
    setTitle(null)
    load()
  }, [load, user])

  async function toggleWatchlist() {
    setWlBusy(true)
    setWlError('')
    try {
      await api(`/watchlist/${title.id}`, { method: title.inWatchlist ? 'DELETE' : 'POST' })
      await load()
    } catch (err) {
      setWlError(err.message)
    } finally {
      setWlBusy(false)
    }
  }

  if (error) {
    return (
      <div className="page">
        <ErrorBox message={error} onRetry={error.includes('not found') ? undefined : load} />
        <Link to="/">‹ Back to search</Link>
      </div>
    )
  }
  if (!title || String(title.id) !== String(id)) {
    return <div className="page"><Loading text="Loading title…" /></div>
  }

  const base = `/title/${title.id}`
  const isOverview = location.pathname.replace(/\/$/, '') === base
  const avg = title.avgRating !== null ? Number(title.avgRating) : null
  const tmdb = title.tmdbRating !== null && title.tmdbRating !== undefined ? Number(title.tmdbRating) : null
  const episodeCount = (title.seasons || []).reduce((n, s) => n + s.episodes.length, 0)

  function goBack() {
    if (window.history.state && window.history.state.idx > 0) navigate(-1)
    else navigate('/')
  }

  const tabs = [
    { to: base, label: 'Overview', end: true },
    { to: `${base}/reviews`, label: 'Reviews', count: title.reviewCount },
    { to: `${base}/review`, label: title.myReview ? 'Your review' : 'Write a review' },
  ]
  if (title.type === 'series') tabs.push({ to: `${base}/episodes`, label: 'Episodes', count: episodeCount })

  return (
    <div className="film-detail">
      <div className={`backdrop-wrap ${isOverview ? '' : 'short'}`}>
        <div
          className={`backdrop ${title.posterUrl ? '' : 'fallback'}`}
          style={title.posterUrl ? { backgroundImage: `url(${title.posterUrl})` } : undefined}
        />
        <div className="backdrop-fade" />
      </div>
      <div className="container film-content">
        {isOverview
          ? <button className="back" onClick={goBack}>‹ Back</button>
          : <Link className="back back-compact" to={base}>‹ Back to {title.title}</Link>}

        {isOverview ? (
          <div className="film-layout">
            <Poster url={title.posterUrl} title={title.title} className="detail-poster" />
            <div className="film-info">
              <span className="eyebrow">
                {title.type === 'series' ? 'Series' : 'Movie'}
                {title.genres.length > 0 && ` · ${title.genres.map((g) => g.name).join(' · ')}`}
              </span>
              <h1>{title.title} {title.year && <em>{title.year}</em>}</h1>
              <p className="film-sub">
                Streaming on{' '}
                {title.platformWebsite
                  ? <a href={title.platformWebsite} target="_blank" rel="noreferrer"><b>{title.platform}</b></a>
                  : <b>{title.platform}</b>}
                {title.durationMin && <> · {title.durationMin} min</>}
                {title.type === 'series' && title.seasons && (
                  <> · {title.seasons.length} season{title.seasons.length === 1 ? '' : 's'}</>
                )}
              </p>
              <div className="score-blocks">
                <div className="score-block">
                  <span className="score-label">TMDB</span>
                  <strong>{tmdb !== null ? tmdb.toFixed(1) : '–'}</strong>
                  <span className="score-sub">
                    {title.tmdbVotes ? `${Number(title.tmdbVotes).toLocaleString('en-US')} votes` : 'No TMDB votes'}
                  </span>
                </div>
                <div className="score-block">
                  <span className="score-label">Seenit</span>
                  <strong>{avg !== null ? avg.toFixed(1) : '–'}</strong>
                  <span className="score-sub">
                    <StaticStars value={avg !== null ? Math.round(avg) : 0} />{' '}
                    {title.reviewCount > 0 ? `${title.reviewCount} review${title.reviewCount === 1 ? '' : 's'}` : 'No reviews yet'}
                  </span>
                </div>
              </div>
              {title.description && <p className="synopsis">{title.description}</p>}
              {title.genres.length > 0 && (
                <div className="chips">
                  {title.genres.map((g) => <Link key={g.id} className="chip" to={`/?genre=${g.id}`}>{g.name}</Link>)}
                </div>
              )}
              <div className="film-actions">
                {user ? (
                  <button className={title.inWatchlist ? 'active' : ''} onClick={toggleWatchlist} disabled={wlBusy}>
                    <span>{title.inWatchlist ? '✓' : '＋'}</span>
                    {title.inWatchlist ? 'In watchlist – Remove' : 'Add to watchlist'}
                  </button>
                ) : (
                  <Link className="film-action-link" to={loginUrl(location.pathname)}>
                    <span>＋</span>Log in to add to watchlist
                  </Link>
                )}
                <Link className="film-action-link" to={`${base}/review`}>
                  <span>★</span>{title.myReview ? 'Edit your review' : 'Rate & review'}
                </Link>
              </div>
              {wlError && <div style={{ marginTop: 12 }}><ErrorBox message={wlError} /></div>}
            </div>
          </div>
        ) : (
          <Link to={base} className="title-compact">
            <Poster url={title.posterUrl} title={title.title} className="compact-poster" />
            <div>
              <span className="eyebrow">{title.type === 'series' ? 'Series' : 'Movie'}</span>
              <h1>{title.title} {title.year && <em>{title.year}</em>}</h1>
              <div className="community-rating small">
                <span className="score score-tmdb">TMDB {tmdb !== null ? tmdb.toFixed(1) : '–'}</span>
                <span className="score score-seenit">
                  <span className="star">★</span> Seenit {avg !== null ? avg.toFixed(1) : '–'}
                  <span className="muted"> ({title.reviewCount} review{title.reviewCount === 1 ? '' : 's'})</span>
                </span>
                <span className="muted">{title.platform}</span>
              </div>
            </div>
          </Link>
        )}

        <SubNav items={tabs} label="Title sections" />
        <Outlet context={{ title, reload: load, user }} />
      </div>
    </div>
  )
}

/* ================= shared pieces ================= */

function ReviewCard({ r, user }) {
  return (
    <div className={`review-card ${user && r.userId === user.userId ? 'mine' : ''}`}>
      <span className="avatar">{r.username[0].toUpperCase()}</span>
      <div>
        <div className="review-head">
          <span className="review-user">{r.username}</span>
          <StaticStars value={r.rating} />
          <span className="review-date">
            {r.watchDate ? `Watched ${fmtDate(r.watchDate)}` : `Reviewed ${fmtDate(r.createdAt)}`}
          </span>
        </div>
        {r.reviewText ? <p>{r.reviewText}</p> : <p className="muted">Rated without a written review.</p>}
      </div>
    </div>
  )
}

/* ================= /title/:id ================= */

export function TitleOverview() {
  const { title, user } = useOutletContext()
  const base = `/title/${title.id}`
  const episodeCount = (title.seasons || []).reduce((n, s) => n + s.episodes.length, 0)
  const p = title.progress

  return (
    <div className="subpage">
      {title.type === 'series' && (
        <Link to={`${base}/episodes`} className="teaser-card">
          <div>
            <span className="eyebrow">Episodes</span>
            <h3>{title.seasons.length} season{title.seasons.length === 1 ? '' : 's'} · {episodeCount} episodes</h3>
            {user && p && p.total > 0 ? (
              <>
                <ProgressBar watched={p.watched} total={p.total} />
                <p className="next-line">
                  {p.nextEpisode
                    ? <>Next up: <b>S{p.nextEpisode.season}E{p.nextEpisode.episode}</b>{p.nextEpisode.title ? ` – ${p.nextEpisode.title}` : ''}</>
                    : '🎉 You have watched every episode.'}
                </p>
              </>
            ) : (
              <p className="muted">{user ? 'Track the episodes you have watched.' : 'Log in to track your progress.'}</p>
            )}
          </div>
          <span className="teaser-arrow">Open episodes ›</span>
        </Link>
      )}

      <SectionTitle title="Latest reviews" />
      <div className="review-list">
        {title.reviews.length === 0 && (
          <Empty>
            No reviews yet. Be the first to write one.
            <Link className="btn btn-primary btn-sm" to={`${base}/review`}>Write a review</Link>
          </Empty>
        )}
        {title.reviews.map((r) => <ReviewCard key={r.reviewId} r={r} user={user} />)}
        {title.reviewCount > 0 && (
          <div className="form-actions">
            <Link className="btn btn-ghost" to={`${base}/reviews`}>See all {title.reviewCount} review{title.reviewCount === 1 ? '' : 's'} ›</Link>
            <Link className="btn btn-primary" to={`${base}/review`}>
              {title.myReview ? 'Edit your review' : 'Write a review'}
            </Link>
          </div>
        )}
      </div>
    </div>
  )
}

/* ================= /title/:id/review ================= */

export function TitleReview() {
  const { title, reload, user } = useOutletContext()
  const location = useLocation()
  const navigate = useNavigate()
  const mine = title.myReview
  const editing = !!mine
  const [rating, setRating] = useState(mine?.rating || 0)
  const [text, setText] = useState(mine?.reviewText || '')
  const [watchDate, setWatchDate] = useState(mine ? (mine.watchDate ? String(mine.watchDate).slice(0, 10) : '') : today())
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (!user) return <Navigate to={loginUrl(location.pathname)} replace />

  const base = `/title/${title.id}`

  async function submit(e) {
    e.preventDefault()
    setError('')
    if (rating < 1 || rating > 5) return setError('Please choose a rating from 1 to 5 stars.')
    if (isFutureDate(watchDate)) return setError('Watch date cannot be in the future.')
    setBusy(true)
    try {
      await api(`/content/${title.id}/review`, {
        method: editing ? 'PUT' : 'POST',
        body: { rating, reviewText: text, watchDate: watchDate || null },
      })
      await reload()
      navigate(`${base}/reviews`, { state: { notice: editing ? 'Your review was updated.' : 'Thanks! Your review was posted.' } })
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  async function remove() {
    if (!window.confirm('Delete your review?')) return
    setBusy(true)
    setError('')
    try {
      await api(`/content/${title.id}/review`, { method: 'DELETE' })
      await reload()
      navigate(`${base}/reviews`, { state: { notice: 'Your review was deleted.' } })
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <div className="subpage form-page">
      <h2>{editing ? 'Edit your review' : `Write a review of ${title.title}`}</h2>
      <p className="muted">
        {editing ? 'Change your rating, text or watch date, or delete the review.' : 'Rate it from 1 to 5 stars. Text and watch date are optional.'}
      </p>
      <form onSubmit={submit} noValidate className="panel">
        <div className="field">
          <label>Your rating</label>
          <StarInput value={rating} onChange={setRating} />
        </div>
        <div className="field">
          <label htmlFor="review-text">Review (optional)</label>
          <textarea id="review-text" value={text} maxLength={5000} onChange={(e) => setText(e.target.value)}
            placeholder="What did you think?" />
          <span className="muted small-note">{text.length} / 5000</span>
        </div>
        <div className="field">
          <label>Watch date (optional)</label>
          <DatePicker value={watchDate} onChange={setWatchDate} idPrefix="watch" minYear={title.year || 1900} />
        </div>
        <ErrorBox message={error} />
        <div className="form-actions">
          <button className="btn btn-primary" disabled={busy}>
            {busy ? 'Saving…' : editing ? 'Save changes' : 'Post review'}
          </button>
          <Link className="btn btn-ghost" to={base}>Cancel</Link>
          {editing && (
            <button type="button" className="btn btn-danger" onClick={remove} disabled={busy}>Delete review</button>
          )}
        </div>
      </form>
    </div>
  )
}

/* ================= /title/:id/reviews ================= */

export function TitleReviews() {
  const { title, user } = useOutletContext()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const page = Math.max(Number(params.get('page')) || 1, 1)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const notice = location.state?.notice || ''

  const load = useCallback(async () => {
    setError('')
    try {
      setData(await api(`/content/${title.id}/reviews?page=${page}`))
    } catch (err) {
      setError(err.message)
    }
  }, [title.id, page])

  useEffect(() => {
    load()
  }, [load, title.reviewCount])

  const base = `/title/${title.id}`
  return (
    <div className="subpage">
      <SuccessBox message={notice} />
      <div className="section-title">
        <h2>All reviews{data ? ` (${data.total})` : ''}</h2>
        <Link className="btn btn-primary btn-sm" to={`${base}/review`}>
          {title.myReview ? 'Edit your review' : 'Write a review'}
        </Link>
      </div>
      {!data && !error && <Loading />}
      <ErrorBox message={error} onRetry={load} />
      {data && data.total === 0 && <Empty>No reviews yet. Be the first to write one.</Empty>}
      {data && data.items.length > 0 && (
        <div className="review-list">
          {data.items.map((r) => <ReviewCard key={r.reviewId} r={r} user={user} />)}
        </div>
      )}
      {data && data.totalPages > 1 && (
        <div className="pager">
          <button className="btn btn-ghost" disabled={page <= 1} onClick={() => setParams(page - 1 > 1 ? { page: page - 1 } : {})}>
            ← Previous
          </button>
          <span className="muted">Page {page} of {data.totalPages}</span>
          <button className="btn btn-ghost" disabled={page >= data.totalPages} onClick={() => setParams({ page: page + 1 })}>
            Next →
          </button>
        </div>
      )}
    </div>
  )
}

/* ================= /title/:id/episodes ================= */

export function TitleEpisodes() {
  const { title, reload, user } = useOutletContext()
  const location = useLocation()
  const [busyId, setBusyId] = useState(null)
  const [error, setError] = useState('')
  const [collapsed, setCollapsed] = useState({})

  if (title.type !== 'series') {
    return (
      <div className="subpage">
        <Empty>Episodes are only available for series. <Link to={`/title/${title.id}`}>Back to overview</Link></Empty>
      </div>
    )
  }
  if (!user) return <Navigate to={loginUrl(location.pathname)} replace />

  async function toggle(ep) {
    setBusyId(ep.episodeId)
    setError('')
    try {
      await api(`/episodes/${ep.episodeId}/watched`, { method: ep.watched ? 'DELETE' : 'POST' })
      await reload()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  async function markSeason(season) {
    setError('')
    setBusyId(`s${season}`)
    try {
      await api(`/content/${title.id}/watched-all?season=${season}`, { method: 'POST' })
      await reload()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  const p = title.progress
  // episodes are watched in order: only the next one can be marked, only the last one unmarked
  const all = title.seasons.flatMap((s) => s.episodes)
  const nextId = all.find((e) => !e.watched)?.episodeId
  const lastId = [...all].reverse().find((e) => e.watched)?.episodeId
  return (
    <div className="subpage">
      {p && p.total > 0 && (
        <div className="panel">
          <h2>Your progress</h2>
          <ProgressBar watched={p.watched} total={p.total} />
          <div className="next-up">
            {p.nextEpisode
              ? <>Next up: <b>S{p.nextEpisode.season}E{p.nextEpisode.episode}</b>{p.nextEpisode.title ? ` – ${p.nextEpisode.title}` : ''}</>
              : <>🎉 You have watched every episode!</>}
          </div>
        </div>
      )}
      <ErrorBox message={error} />
      {title.seasons.length === 0 && <Empty>No episodes have been added yet.</Empty>}
      {title.seasons.map((s, i) => {
        const earlierDone = title.seasons.slice(0, i).every((x) => x.episodes.every((e) => e.watched))
        const watchedCount = s.episodes.filter((e) => e.watched).length
        const isCollapsed = collapsed[s.season]
        return (
          <div className="season" key={s.season}>
            <div className="season-head" onClick={() => setCollapsed({ ...collapsed, [s.season]: !isCollapsed })}>
              <h3>{isCollapsed ? '▸' : '▾'} Season {s.season}</h3>
              <span className="season-tools">
                {watchedCount} / {s.episodes.length}
                {watchedCount < s.episodes.length && (
                  <button className="btn btn-ghost btn-sm" disabled={!earlierDone || busyId === `s${s.season}`}
                    title={earlierDone ? '' : 'Finish the earlier seasons first'}
                    onClick={(e) => { e.stopPropagation(); markSeason(s.season) }}>
                    Mark all watched
                  </button>
                )}
              </span>
            </div>
            {!isCollapsed && s.episodes.map((ep) => (
              <label className={`episode ${ep.watched ? 'watched' : ''}`} key={ep.episodeId}>
                <input type="checkbox" checked={ep.watched} disabled={busyId === ep.episodeId || ep.episodeId !== (ep.watched ? lastId : nextId)}
                  onChange={() => toggle(ep)} aria-label={`Watched S${s.season}E${ep.episodeNo}`} />
                <span className="episode-no">S{s.season}E{ep.episodeNo}</span>
                <span className="episode-title">{ep.title || `Episode ${ep.episodeNo}`}</span>
                {ep.durationMin && <span className="episode-dur">{ep.durationMin} min</span>}
              </label>
            ))}
          </div>
        )
      })}
    </div>
  )
}
