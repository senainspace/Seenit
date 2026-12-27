import { useCallback, useEffect, useState } from 'react'
import {
  Link, Navigate, Outlet, useLocation, useNavigate, useOutletContext, useParams, useSearchParams,
} from 'react-router-dom'
import { api, fmtDate, qs, today } from '../api.js'
import { useAuth } from '../auth.jsx'
import { fullName } from '../cinemas.js'
import { CinemaChips, ShowtimesDialog } from '../components/Cinemas.jsx'
import DatePicker, { isFutureDate } from '../components/DatePicker.jsx'
import { ChevronIcon } from '../components/icons.jsx'
import { AddToList } from '../components/Lists.jsx'
import ReviewCard from '../components/ReviewCard.jsx'
import {
  BackLink, Empty, ErrorBox, Loading, Poster, ProgressBar, SectionTitle, StarInput, StaticStars, SubNav, SuccessBox,
} from '../components/ui.jsx'
import { myCountry } from '../country.js'
import { usePageTitle } from '../hooks.js'
import { TitleCard } from './Home.jsx'
import { locale, placeName, tx } from '../i18n.js'

const inCinemas = (title) => title.cinemaDate && Date.now() - new Date(title.cinemaDate) < 56 * 24 * 3600e3

const loginUrl = (path) => `/login?next=${encodeURIComponent(path)}`

/* ================= layout: /title/:id/* ================= */

export function TitleLayout() {
  const { id } = useParams()
  const { user } = useAuth()
  const location = useLocation()
  const [title, setTitle] = useState(null)
  const [error, setError] = useState('')
  const [wlBusy, setWlBusy] = useState(false)
  const [wlError, setWlError] = useState('')
  const [listing, setListing] = useState(false)
  const [showtimes, setShowtimes] = useState(false)

  usePageTitle(title?.title)

  const load = useCallback(async () => {
    try {
      setTitle(await api(`/content/${id}${qs({ region: myCountry })}`))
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
        <ErrorBox message={error} onRetry={error === tx('Title not found.') ? undefined : load} />
        <BackLink to="/" />
      </div>
    )
  }
  if (!title || String(title.id) !== String(id)) {
    return <div className="page"><Loading text={tx('Loading title…')} /></div>
  }

  const base = `/title/${title.id}`
  const isOverview = location.pathname.replace(/\/$/, '') === base
  const avg = title.avgRating !== null ? Number(title.avgRating) : null
  const tmdb = title.tmdbRating !== null && title.tmdbRating !== undefined ? Number(title.tmdbRating) : null
  const episodeCount = (title.seasons || []).reduce((n, s) => n + s.episodes.length, 0)

  const tabs = [
    { to: base, label: tx('Overview'), end: true },
    { to: `${base}/reviews`, label: tx('Reviews'), count: title.reviewCount },
  ]
  if (title.type === 'series') tabs.push({ to: `${base}/episodes`, label: tx('Episodes'), count: episodeCount })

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
        <BackLink to={isOverview ? '/' : base} className={`back ${isOverview ? '' : 'back-compact'}`} />

        {isOverview ? (
          <div className="film-layout">
            <Poster url={title.posterUrl} title={title.title} className="detail-poster" />
            <div className="film-info">
              <span className="eyebrow">{title.type === 'series' ? tx('Series') : tx('Movie')}</span>
              <h1>{title.title} {title.year && <em>{title.year}</em>}</h1>
              <p className="film-sub">
                {title.cinemaDate && <>{tx('In cinemas from')}{' '}<b>{fmtDate(title.cinemaDate)}</b></>}
                {title.cinemaDate && title.platform !== 'Other' && ' · '}
                {!(title.cinemaDate && title.platform === 'Other') && <>{tx('Streaming on')}{' '}
                {title.platformWebsite
                  ? <a href={title.platformWebsite} target="_blank" rel="noreferrer"><b>{tx(title.platform)}</b></a>
                  : <b>{tx(title.platform)}</b>}</>}
                {title.durationMin && <>{' '}{tx('· {0} min', title.durationMin)}</>}
                {title.type === 'series' && title.seasons && (
                  <>{' '}{tx('· {0} season{1}', title.seasons.length, title.seasons.length === 1 ? '' : 's')}</>
                )}
              </p>
              <div className="score-blocks">
                <div className="score-block">
                  <span className="score-label">{tx('TMDB')}</span>
                  <strong>{tmdb !== null ? tmdb.toFixed(1) : '–'}</strong>
                  <span className="score-sub">
                    {title.tmdbVotes ? tx('{0} votes', Number(title.tmdbVotes).toLocaleString(locale)) : tx('No TMDB votes')}
                  </span>
                </div>
                <div className="score-block">
                  <span className="score-label">{tx('Seenit')}</span>
                  <strong>{avg !== null ? avg.toFixed(1) : '–'}</strong>
                  <span className="score-sub">
                    <StaticStars value={avg !== null ? Math.round(avg * 4) / 4 : 0} />{' '}
                    {title.reviewCount > 0 ? tx('{0} review{1}', title.reviewCount, title.reviewCount === 1 ? '' : 's') : tx('No reviews yet')}
                  </span>
                </div>
              </div>
              {title.description && <p className="synopsis">{title.description}</p>}
              {title.genres.length > 0 && (
                <div className="chips">
                  {title.genres.map((g) => <Link key={g.id} className="chip" to={`/?genre=${g.id}`}>{tx(g.name)}</Link>)}
                </div>
              )}
              <div className="film-actions">
                {user ? (
                  <button className={title.inWatchlist ? 'active' : ''} aria-pressed={title.inWatchlist} onClick={toggleWatchlist} disabled={wlBusy}>
                    <span>{title.inWatchlist ? '✓' : '＋'}</span>
                    {title.inWatchlist ? tx('In your watchlist') : tx('Add to watchlist')}
                  </button>
                ) : (
                  <Link className="film-action-link" to={loginUrl(location.pathname)}>
                    <span>＋</span>{tx('Log in to add to watchlist')}
                  </Link>
                )}
                {/* with a review, Edit is on your own card, the first one below */}
                {!title.myReview && <Link className="film-action-link" to={`${base}/review`}><span>★</span>{tx('Rate & review')}</Link>}
                {user && <button onClick={() => setListing(true)}><span>＋</span>{tx('Add to list')}</button>}
                {user && <Link className="film-action-link" to={`/messages?title=${title.id}`}>{tx('Send to a friend')}</Link>}
                {inCinemas(title) && (
                  <button onClick={() => setShowtimes(true)}>{tx('Showtimes near me')}</button>
                )}
              </div>
              {showtimes && <ShowtimesDialog title={title.title} onClose={() => setShowtimes(false)} />}
              {listing && <AddToList contentId={title.id} title={title.title} onClose={() => setListing(false)} />}
              {wlError && <div style={{ marginTop: 12 }}><ErrorBox message={wlError} /></div>}
            </div>
          </div>
        ) : (
          <Link to={base} replace className="title-compact">
            <Poster url={title.posterUrl} title={title.title} className="compact-poster" />
            <div>
              <span className="eyebrow">{title.type === 'series' ? tx('Series') : tx('Movie')}</span>
              <h1>{title.title} {title.year && <em>{title.year}</em>}</h1>
              <div className="community-rating small">
                <span className="score score-tmdb">{tx('TMDB {0}', tmdb !== null ? tmdb.toFixed(1) : '–')}</span>
                <span className="score score-seenit">
                  <span className="star">★</span>{' '}{tx('Seenit {0}', avg !== null ? avg.toFixed(1) : '–')}
                  <span className="muted">{' '}{tx('({0} review{1})', title.reviewCount, title.reviewCount === 1 ? '' : 's')}</span>
                </span>
                <span className="muted">{tx(title.platform)}</span>
              </div>
            </div>
          </Link>
        )}

        <SubNav items={tabs} label={tx('Title sections')} />
        <Outlet context={{ title, reload: load, user }} />
      </div>
    </div>
  )
}

/* ================= shared pieces ================= */

function SimilarTitles({ title }) {
  const [items, setItems] = useState([])
  useEffect(() => {
    let cancelled = false
    api(`/content/${title.id}/similar`).then((d) => !cancelled && setItems(d)).catch(() => {}) // extra content: the page works without it
    return () => { cancelled = true }
  }, [title.id])
  if (items.length === 0) return null
  return (
    <>
      <SectionTitle title={title.type === 'series' ? tx('Similar series') : tx('Similar movies')} />
      <div className="poster-row">{items.map((item) => <TitleCard key={item.id} item={item} compact />)}</div>
    </>
  )
}

/* ================= /title/:id ================= */

export function TitleOverview() {
  const { title, reload, user } = useOutletContext()
  const base = `/title/${title.id}`
  const episodeCount = (title.seasons || []).reduce((n, s) => n + s.episodes.length, 0)
  const p = title.progress

  return (
    <>
      <div className="subpage">
        {title.type === 'series' && (
          <Link to={`${base}/episodes`} className="teaser-card">
            <div>
              <span className="eyebrow">{tx('Episodes')}</span>
              <h3>{tx('{0} season{1} · {2} episodes', title.seasons.length, title.seasons.length === 1 ? '' : 's', episodeCount)}</h3>
              {user && p && p.total > 0 ? (
                <>
                  <ProgressBar watched={p.watched} total={p.total} />
                  <p className="next-line">
                    {p.nextEpisode
                      ? <>{tx('Next up:')}{' '}<b>S{p.nextEpisode.season}E{p.nextEpisode.episode}</b>{p.nextEpisode.title ? ` – ${p.nextEpisode.title}` : ''}</>
                      : tx('You have watched every episode.')}
                  </p>
                </>
              ) : (
                <p className="muted">{user ? tx('Track the episodes you have watched.') : tx('Log in to track your progress.')}</p>
              )}
            </div>
            <span className="teaser-arrow">{tx('Open episodes ›')}</span>
          </Link>
        )}

        <SectionTitle title={tx('Latest reviews')} />
        <div className="review-list">
          {title.reviews.length === 0 && (
            <Empty>{tx('No reviews yet. Be the first to write one.')}</Empty>
          )}
          {title.reviews.map((r) => <ReviewCard key={r.reviewId} r={r} onDeleted={reload} />)}
        </div>
      </div>
      <SimilarTitles title={title} />
    </>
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
  const [place, setPlace] = useState(mine?.watchPlace || '')
  const [atCinema, setAtCinema] = useState(place === 'Cinema')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (!user) return <Navigate to={loginUrl(location.pathname)} replace />

  const base = `/title/${title.id}`
  const places = [...new Set(['Cinema', 'Netflix', 'Prime Video', 'Disney+', 'TV', title.platform !== 'Other' && title.platform].filter(Boolean))]

  async function submit(e) {
    e.preventDefault()
    setError('')
    if (!rating) return setError(tx('Please choose a rating.'))
    if (isFutureDate(watchDate)) return setError(tx('Watch date cannot be in the future.'))
    setBusy(true)
    try {
      await api(`/content/${title.id}/review`, {
        method: editing ? 'PUT' : 'POST',
        body: { rating, reviewText: text, watchDate: watchDate || null, watchPlace: place },
      })
      await reload()
      navigate(`${base}/reviews`, { state: { notice: editing ? tx('Your review was updated.') : tx('Thanks! Your review was posted.') }, replace: true })
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  async function remove() {
    if (!window.confirm(tx('Delete your review?'))) return
    setBusy(true)
    setError('')
    try {
      await api(`/content/${title.id}/review`, { method: 'DELETE' })
      await reload()
      navigate(`${base}/reviews`, { state: { notice: tx('Your review was deleted.') }, replace: true })
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <div className="subpage form-page">
      <h2>{editing ? tx('Edit your review') : tx('Write a review of {0}', title.title)}</h2>
      <p className="muted">
        {editing ? tx('Change your rating, text, watch date or place, or delete the review.') : tx('Tap or drag over the stars; − and + change it by a quarter. Everything else is optional.')}
      </p>
      <form onSubmit={submit} noValidate className="panel">
        <div className="field">
          <span className="field-label" id="rating-label">{tx('Your rating')}</span>
          <StarInput value={rating} onChange={setRating} labelledBy="rating-label" />
        </div>
        <div className="field">
          <label htmlFor="review-text">{tx('Review (optional)')}</label>
          <textarea id="review-text" value={text} maxLength={5000} onChange={(e) => setText(e.target.value)}
            placeholder={tx('What did you think?')} />
          <span className="muted small-note">{text.length} / 5000</span>
        </div>
        <div className="field">
          <label>{tx('Watch date (optional)')}</label>
          <DatePicker value={watchDate} onChange={setWatchDate} idPrefix="watch" minYear={title.year || 1900} />
        </div>
        <div className="field">
          <label htmlFor="watch-place">{tx('Where did you watch it? (optional)')}</label>
          <div className="chips">
            {places.map((p) => (
              <button key={p} type="button" className={`chip ${place === p ? 'active' : ''}`} aria-pressed={place === p}
                onClick={() => {
                  setPlace(place === p ? '' : p)
                  setAtCinema(p === 'Cinema' && place !== p)
                }}>{placeName(p)}</button>
            ))}
          </div>
          {atCinema && <CinemaChips value={place} onChange={setPlace} nameOf={fullName} />}
          <input id="watch-place" value={placeName(place)} maxLength={80} onChange={(e) => setPlace(e.target.value)}
            placeholder={tx('Or type a place')} autoComplete="off" />
        </div>
        <ErrorBox message={error} />
        <div className="form-actions">
          <button className="btn btn-primary" disabled={busy}>
            {busy ? tx('Saving…') : editing ? tx('Save changes') : tx('Post review')}
          </button>
          <Link className="btn btn-ghost" to={base}>{tx('Cancel')}</Link>
          {editing && (
            <button type="button" className="btn btn-danger" onClick={remove} disabled={busy}>{tx('Delete review')}</button>
          )}
        </div>
      </form>
    </div>
  )
}

/* ================= /title/:id/reviews ================= */

export function TitleReviews() {
  const { title, reload } = useOutletContext()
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
        <h2>{tx('All reviews')}</h2>
        {!title.myReview && <Link className="btn btn-primary btn-sm" to={`${base}/review`}>{tx('Write a review')}</Link>}
      </div>
      {!data && !error && <Loading />}
      <ErrorBox message={error} onRetry={load} />
      {data && data.total === 0 && <Empty>{tx('No reviews yet. Be the first to write one.')}</Empty>}
      {data && data.items.length > 0 && (
        <div className="review-list">
          {data.items.map((r) => <ReviewCard key={r.reviewId} r={r} onDeleted={reload} />)}
        </div>
      )}
      {data && data.totalPages > 1 && (
        <div className="pager">
          <button className="btn btn-ghost" disabled={page <= 1} onClick={() => setParams(page - 1 > 1 ? { page: page - 1 } : {})}>
            {tx('← Previous')}
          </button>
          <span className="muted">{tx('Page {0} of {1}', page, data.totalPages)}</span>
          <button className="btn btn-ghost" disabled={page >= data.totalPages} onClick={() => setParams({ page: page + 1 })}>
            {tx('Next →')}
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
        <Empty>{tx('Episodes are only available for series.')}{' '}<Link to={`/title/${title.id}`}>{tx('Back to overview')}</Link></Empty>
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

  async function clearAll() {
    if (!window.confirm(tx('Mark every episode of {0} as not watched?', title.title))) return
    setError('')
    setBusyId('all')
    try {
      await api(`/content/${title.id}/watched-all`, { method: 'DELETE' })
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
          <h2>{tx('Your progress')}</h2>
          <ProgressBar watched={p.watched} total={p.total} />
          <div className="next-up">
            {p.nextEpisode
              ? <>{tx('Next up:')}{' '}<b>S{p.nextEpisode.season}E{p.nextEpisode.episode}</b>{p.nextEpisode.title ? ` – ${p.nextEpisode.title}` : ''}</>
              : <>{tx('You have watched every episode!')}</>}
          </div>
          {p.watched > 0 && <button className="link-button danger clear-progress" disabled={busyId === 'all'} onClick={clearAll}>{tx('Clear my progress')}</button>}
        </div>
      )}
      <ErrorBox message={error} />
      {title.seasons.length === 0 && <Empty>{tx('No episodes have been added yet.')}</Empty>}
      {title.seasons.map((s, i) => {
        const earlierDone = title.seasons.slice(0, i).every((x) => x.episodes.every((e) => e.watched))
        const watchedCount = s.episodes.filter((e) => e.watched).length
        const isCollapsed = collapsed[s.season]
        return (
          <div className="season" key={s.season}>
            <div className="season-head">
              <h3>
                <button aria-expanded={!isCollapsed} onClick={() => setCollapsed({ ...collapsed, [s.season]: !isCollapsed })}>
                  <ChevronIcon open={!isCollapsed} />{' '}{tx('Season {0}', s.season)}
                </button>
              </h3>
              <span className="season-tools">
                {watchedCount} / {s.episodes.length}
                {watchedCount < s.episodes.length && (
                  <button className="btn btn-ghost btn-sm" disabled={!earlierDone || busyId === `s${s.season}`}
                    title={earlierDone ? '' : tx('Finish the earlier seasons first')}
                    onClick={() => markSeason(s.season)}>
                    {tx('Mark all watched')}
                  </button>
                )}
              </span>
            </div>
            {!isCollapsed && s.episodes.map((ep) => (
              <label className={`episode ${ep.watched ? 'watched' : ''}`} key={ep.episodeId}>
                <input type="checkbox" checked={ep.watched} disabled={busyId === ep.episodeId || ep.episodeId !== (ep.watched ? lastId : nextId)}
                  onChange={() => toggle(ep)} aria-label={tx('Watched S{0}E{1}', s.season, ep.episodeNo)} />
                <span className="episode-no">S{s.season}E{ep.episodeNo}</span>
                <span className="episode-title">{ep.title || tx('Episode {0}', ep.episodeNo)}</span>
                {ep.durationMin && <span className="episode-dur">{tx('{0} min', ep.durationMin)}</span>}
              </label>
            ))}
          </div>
        )
      })}
    </div>
  )
}
