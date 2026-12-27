import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, Outlet, useLocation, useNavigate, useOutletContext } from 'react-router-dom'
import { api, fmtDate } from '../api.js'
import { useAuth } from '../auth.jsx'
import { Diary, MiniPoster, ProfileHeader, ProfileShowcase, RatedPoster } from '../components/Profile.jsx'
import { byWatchDate, watchLine } from '../diary.js'
import { usePageTitle } from '../hooks.js'
import {
  BackLink, Empty, ErrorBox, Loading, Poster, ProgressBar, SectionTitle, StaticStars, SubNav, TypeBadge,
} from '../components/ui.jsx'
import { tx } from '../i18n.js'

/* ================= layout: /profile/* ================= */

export function ProfileLayout() {
  usePageTitle(tx('My profile'))
  const { user, updateAvatar } = useAuth()
  const username = user?.username
  const location = useLocation()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      const [mine, profile] = await Promise.all([api('/profile'), api(`/users/${encodeURIComponent(username)}`)])
      setData({ ...mine, profile })
      updateAvatar(profile.avatarVersion)
    } catch (err) {
      setError(err.message)
    }
  }, [username, updateAvatar])

  useEffect(() => {
    if (username) load()
  }, [username, load])

  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />

  const isOverview = location.pathname.replace(/\/$/, '') === '/profile'
  return (
    <div className="page">
      {!isOverview && <BackLink to="/profile" />}
      {!data && !error && <Loading text={tx('Loading your profile…')} />}
      <ErrorBox message={error} onRetry={load} />
      {data && (
        <>
          <ProfileHeader profile={data.profile} compact={!isOverview} />
          <SubNav
            label={tx('Profile sections')}
            items={[
              { to: '/profile', label: tx('Profile'), end: true },
              { to: '/profile/films', label: tx('Watched'), count: data.reviews.length },
              { to: '/profile/diary', label: tx('Diary') },
              { to: '/profile/reviews', label: tx('Reviews'), count: data.reviews.filter((r) => r.reviewText).length },
              { to: '/profile/watchlist', label: tx('Watchlist'), count: data.watchlist.length },
              { to: '/profile/lists', label: tx('Lists') },
              { to: '/profile/progress', label: tx('Series'), count: data.series.length },
              { to: '/profile/settings', label: tx('Settings') },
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
          {watchLine(r)}
        </span>
        <h2>{r.title} <TypeBadge type={r.type} /></h2>
        <StaticStars value={r.rating} />
        {r.reviewText && <p>{r.reviewText}</p>}
        <small>{tx('Open title ›')}</small>
      </div>
    </Link>
  )
}

const isFinished = (s) => s.watched >= s.total

function ProgressRow({ s }) {
  return (
    <Link to={`/title/${s.id}/episodes`} className="review-row">
      <Poster url={s.posterUrl} title={s.title} className="row-thumb" />
      <div>
        <h2>{s.title}</h2>
        <ProgressBar watched={s.watched} total={s.total} />
        <p className="next-line">
          {isFinished(s)
            ? tx('Completed – every episode watched')
            : <>{tx('Next up:')}{' '}<b>S{s.nextSeason}E{s.nextEpisode}</b>{s.nextTitle ? ` – ${s.nextTitle}` : ''}</>}
        </p>
        <small>{isFinished(s) ? tx('See episodes') : tx('Continue watching')} ›</small>
      </div>
    </Link>
  )
}

/* ================= /profile ================= */

export function ProfileOverview() {
  const { data, reload } = useOutletContext()
  const navigate = useNavigate()
  const unfinished = data.series.filter((s) => !isFinished(s))
  return (
    <div className="subpage wide">
      <ProfileShowcase profile={data.profile} own onChange={reload}>
        {unfinished.length > 0 && (
          <>
            <SectionTitle title={tx('Continue watching')} action={tx('All')} onAction={() => navigate('/profile/progress')} />
            <div className="review-list">{unfinished.slice(0, 2).map((s) => <ProgressRow key={s.id} s={s} />)}</div>
          </>
        )}
        {data.watchlist.length > 0 && (
          <>
            <SectionTitle title={tx('Watchlist')} action={tx('All')} onAction={() => navigate('/profile/watchlist')} />
            <div className="mini-posters">
              {data.watchlist.slice(0, 5).map((w) => <MiniPoster key={w.id} id={w.id} title={w.title} url={w.posterUrl} />)}
            </div>
          </>
        )}
      </ProfileShowcase>
    </div>
  )
}

/* ================= /profile/films, /profile/diary ================= */

// Long lists grow on request instead of drawing thousands of posters at once.
function useMore(items, step = 60) {
  const [limit, setLimit] = useState(step)
  const more = items.length > limit
    && <button className="btn btn-ghost more" onClick={() => setLimit(limit + step)}>{tx('Show more')}</button>
  return [items.slice(0, limit), more]
}

const nothingYet = <Empty>{tx('You haven\'t rated anything yet.')}{' '}<Link to="/">{tx('Find something to rate')}</Link></Empty>

export function ProfileFilms() {
  const { data } = useOutletContext()
  const [items, more] = useMore(data.reviews)
  return (
    <div className="subpage wide">
      {items.length === 0 && nothingYet}
      <div className="film-wall">{items.map((r) => <RatedPoster key={r.reviewId} r={r} />)}</div>
      {more}
    </div>
  )
}

export function ProfileDiary() {
  const { data } = useOutletContext()
  const [items, more] = useMore(byWatchDate(data.reviews))
  return (
    <div className="subpage">
      {items.length === 0 && nothingYet}
      <Diary entries={items} />
      {more}
    </div>
  )
}

/* ================= /profile/reviews ================= */

export function ProfileReviews() {
  const { data } = useOutletContext()
  const [items, more] = useMore(data.reviews.filter((r) => r.reviewText))
  return (
    <div className="subpage review-list">
      {items.length === 0 && <Empty>{tx('You haven\'t written a review yet.')}</Empty>}
      {items.map((r) => <ReviewRow key={r.reviewId} r={r} />)}
      {more}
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
        <Empty>{tx('Your watchlist is empty.')}{' '}<Link to="/">{tx('Browse titles')}</Link></Empty>
      ) : (
        <div className="poster-grid">
          {data.watchlist.map((w) => (
            <div className="poster-wrap" key={w.id}>
              <Link to={`/title/${w.id}`} className="poster-card">
                <div className="poster-frame">
                  <Poster url={w.posterUrl} title={w.title} />
                </div>
                <span className="poster-name" title={w.title}>{w.title}</span>
                <div className="poster-meta">{w.year && `${w.year} · `}{tx(w.platform)}<br />{tx('Added {0}', fmtDate(w.addedDate))}</div>
              </Link>
              <button className="remove" disabled={busy === w.id} onClick={() => remove(w.id)}>{tx('Remove')}</button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/* ================= /profile/progress ================= */

// choose the last episode you watched; everything before it counts as watched too
function ProgressEdit({ s, onSaved, onCancel }) {
  const [seasons, setSeasons] = useState(null)
  const [pick, setPick] = useState({ season: 0, episodeId: 0 })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    api(`/content/${s.id}`).then((title) => {
      if (!active) return
      const all = title.seasons.flatMap((x) => x.episodes.map((e) => ({ season: x.season, episodeId: e.episodeId, watched: e.watched })))
      const last = all.findLast((e) => e.watched) || all[0]
      setPick({ season: last.season, episodeId: last.episodeId })
      setSeasons(title.seasons)
    }).catch((err) => active && setError(err.message))
    return () => { active = false }
  }, [s.id])

  function chooseSeason(season) {
    const { episodes } = seasons.find((x) => x.season === season)
    setPick({ season, episodeId: episodes[episodes.length - 1].episodeId })
  }

  async function save(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api(`/content/${s.id}/progress`, { method: 'PUT', body: { episodeId: pick.episodeId } })
      await onSaved()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  const episodes = seasons?.find((x) => x.season === pick.season)?.episodes || []
  return (
    <form className="progress-edit" onSubmit={save}>
      <ErrorBox message={error} />
      <p>{tx('Last episode you watched')}</p>
      {seasons && (
        <div className="progress-edit-row">
          <select aria-label={tx('Season')} value={pick.season} onChange={(e) => chooseSeason(Number(e.target.value))}>
            {seasons.map((x) => <option key={x.season} value={x.season}>{tx('Season {0}', x.season)}</option>)}
          </select>
          <select aria-label={tx('Episode')} value={pick.episodeId} onChange={(e) => setPick({ ...pick, episodeId: Number(e.target.value) })}>
            {episodes.map((x) => <option key={x.episodeId} value={x.episodeId}>E{x.episodeNo}{x.title ? ` – ${x.title}` : ''}</option>)}
          </select>
        </div>
      )}
      <div className="progress-edit-row">
        <button className="btn btn-primary btn-sm" disabled={busy || !seasons}>{tx('Save')}</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>{tx('Cancel')}</button>
      </div>
    </form>
  )
}

export function ProfileProgress() {
  const { data, reload } = useOutletContext()
  const [busy, setBusy] = useState(null)
  const [editing, setEditing] = useState(null)
  const [error, setError] = useState('')

  async function remove(s) {
    if (!window.confirm(tx('Remove {0} from your series? All its episodes are marked as not watched.', s.title))) return
    setBusy(s.id)
    setError('')
    try {
      await api(`/content/${s.id}/watched-all`, { method: 'DELETE' })
      await reload()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="subpage review-list">
      <ErrorBox message={error} />
      {data.series.length === 0 && <Empty>{tx('Mark an episode as watched on a series page to see your progress here.')}</Empty>}
      {data.series.map((s) => (
        <div className="progress-item" key={s.id}>
          <ProgressRow s={s} />
          {editing === s.id ? (
            <ProgressEdit s={s} onCancel={() => setEditing(null)} onSaved={async () => { await reload(); setEditing(null) }} />
          ) : (
            <div className="progress-tools">
              <button className="link-button" onClick={() => setEditing(s.id)} aria-label={tx('Edit {0}', s.title)}>{tx('Edit')}</button>
              <button className="link-button danger" disabled={busy === s.id} onClick={() => remove(s)} aria-label={tx('Remove {0}', s.title)}>{tx('Remove')}</button>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
