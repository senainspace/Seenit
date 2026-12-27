import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, coverUrl, fmtDate, qs } from '../api.js'
import { byWatchDate, dayOf, duration, groupByMonth } from '../diary.js'
import ReviewCard from './ReviewCard.jsx'
import { starText } from '../stars.js'
import { Avatar, Empty, ErrorBox, Poster, SectionTitle, StaticStars } from './ui.jsx'
import { locale, plural, tx } from '../i18n.js'

/* ================= header ================= */

export function ProfileHeader({ profile, compact = false, children }) {
  const art = profile.favorites[0]?.posterUrl
  const cover = !compact && profile.coverVersion
  const { films, series, thisYear } = profile.counts
  return (
    <section className={`profile-top ${cover ? 'has-cover' : ''}`}>
      {cover && <img className="profile-cover" src={coverUrl(profile.username, profile.coverVersion)} alt="" />}
      {art && !compact && !cover && <div className="profile-glow" style={{ '--art': `url(${JSON.stringify(art)})` }} />}
      <div className="profile-band">
        <Avatar name={profile.username} version={profile.avatarVersion} large={!compact} />
        <div className="identity">
          <h1>{profile.username}</h1>
          {!compact && <p>{tx('Joined {0}', fmtDate(profile.joinDate))}</p>}
          {!compact && children && <div className="profile-actions">{children}</div>}
        </div>
        <div className="stats">
          <b>{films}<small>{tx('Films')}</small></b>
          <b>{series}<small>{tx('Series')}</small></b>
          <b>{thisYear}<small>{tx('This year')}</small></b>
          <b>{profile.friendCount}<small>{tx('Friends')}</small></b>
        </div>
      </div>
      {!compact && profile.bio && <p className="profile-bio">{profile.bio}</p>}
    </section>
  )
}

/* ================= posters ================= */

export function MiniPoster({ id, title, url }) {
  return (
    <Link to={`/title/${id}`} className="mini-poster" title={title}>
      <div className="poster-frame"><Poster url={url} title={title} /></div>
    </Link>
  )
}

export function RatedPoster({ r }) {
  return (
    <div>
      <MiniPoster id={r.contentId} title={r.title} url={r.posterUrl} />
      <span className="rated-stars" role="img" aria-label={tx('{0} out of 5', r.rating)}>{starText(r.rating)}</span>
    </div>
  )
}

/* ================= favourites ================= */

export function TitlePicker({ heading, onPick, onClose }) {
  const dialog = useRef(null)
  const input = useRef(null)
  const [q, setQ] = useState('')
  const [items, setItems] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    dialog.current.showModal()
    input.current.focus() // the dialog itself would focus the Close button
  }, [])

  useEffect(() => {
    if (!q.trim()) return undefined
    let cancelled = false
    const timer = setTimeout(() => {
      api(`/content${qs({ q: q.trim() })}`)
        .then((d) => { if (!cancelled) { setItems(d.items.slice(0, 8)); setError('') } })
        .catch((err) => !cancelled && setError(err.message))
    }, 250)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [q])

  return (
    <dialog className="picker" ref={dialog} onClose={onClose} aria-labelledby="picker-title">
      <div className="picker-head">
        <h2 id="picker-title">{heading}</h2>
        <button className="btn btn-ghost btn-sm" onClick={() => dialog.current.close()}>{tx('Close')}</button>
      </div>
      <input type="search" ref={input} placeholder={tx('Search titles')} aria-label={tx('Search titles')} value={q} onChange={(e) => setQ(e.target.value)} />
      <ErrorBox message={error} />
      <ul>
        {q.trim() && items.map((t) => (
          <li key={t.id}>
            <button onClick={() => onPick(t)}>
              <Poster url={t.posterUrl} title={t.title} />
              <span>{t.title} <span className="muted">{t.year}</span></span>
            </button>
          </li>
        ))}
      </ul>
    </dialog>
  )
}

function Favorites({ favorites, own, onChange }) {
  const [picking, setPicking] = useState(false)
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState('')

  async function save(ids) {
    setPicking(false)
    setError('')
    try {
      await api('/profile/favorites', { method: 'PUT', body: { ids } })
      await onChange()
    } catch (err) {
      setError(err.message)
    }
  }

  if (!own && favorites.length === 0) return null
  const ids = favorites.map((f) => f.id)
  return (
    <>
      <div className="section-title">
        <h2>{tx('Favourites')}</h2>
        {own && favorites.length > 0 && <button onClick={() => setEditing(!editing)}>{editing ? tx('Done') : tx('Edit')}</button>}
      </div>
      <ErrorBox message={error} />
      <div className="four">
        {favorites.map((f) => (
          <div className="fav-slot" key={f.id}>
            <MiniPoster id={f.id} title={f.title} url={f.posterUrl} />
            {editing && (
              <button className="fav-remove" aria-label={tx('Remove {0} from favourites', f.title)} onClick={() => save(ids.filter((id) => id !== f.id))}>
                <span aria-hidden="true">×</span>
              </button>
            )}
          </div>
        ))}
        {own && Array.from({ length: 4 - favorites.length }, (_, i) => (
          <button className="fav-add" key={i} aria-label={tx('Add a favourite')} onClick={() => setPicking(true)}>+</button>
        ))}
      </div>
      {picking && <TitlePicker heading={tx('Pick a favourite')} onPick={(t) => save([...ids, t.id])} onClose={() => setPicking(false)} />}
    </>
  )
}

/* ================= side column ================= */

function Histogram({ ratings, average }) {
  const most = Math.max(1, ...ratings.map((r) => r.count))
  return (
    <>
      <SectionTitle title={average === null ? tx('Ratings') : tx('Ratings · {0}', Number(average).toFixed(1))} />
      <ul className="histogram">
        {ratings.map((r) => (
          <li key={r.rating} title={tx('{0} and {1} stars', r.rating - 0.25, r.rating)} aria-label={tx('{0} titles with {1} or {2} stars', r.count, r.rating - 0.25, r.rating)}>
            {r.count}<i style={{ height: `${(r.count / most) * 75}%` }} />
          </li>
        ))}
      </ul>
      <div className="histogram-scale" aria-hidden="true"><span>½</span><span>★★★★★</span></div>
    </>
  )
}

export function Diary({ entries }) {
  return (
    <div className="diary">
      {groupByMonth(entries).map((g) => [
        <h3 key={g.month}>{g.month}</h3>,
        <ol key={`${g.month}-list`}>
          {g.entries.map((r) => (
            <li key={r.reviewId}>
              <Link to={`/title/${r.contentId}`}>
                <time dateTime={dayOf(r)}>{Number(dayOf(r).slice(8))}</time>
                <Poster url={r.posterUrl} title={r.title} />
                <b>{r.title}</b>
                <StaticStars value={r.rating} />
              </Link>
            </li>
          ))}
        </ol>,
      ])}
    </div>
  )
}

/* ================= time watched ================= */

function WatchTime({ profile, own }) {
  const { total, films, series, thisYear, episodes } = profile.watchTime
  const { counts } = profile
  return (
    <section className="watch-time" aria-label={tx('Time watched')}>
      <SectionTitle title={tx('Time watched')} />
      <div className="stat-grid">
        <div className="stat-card"><span>{tx('In total')}</span><b>{duration(total)}</b><span>{tx('{0}, {1} series', plural(counts.films, 'film'), counts.series.toLocaleString(locale))}</span></div>
        <div className="stat-card"><span>{tx('Films')}</span><b>{duration(films)}</b><span>{plural(counts.films, 'film')}</span></div>
        <div className="stat-card"><span>{tx('Series')}</span><b>{episodes ? duration(series) : '–'}</b><span>{episodes ? plural(episodes, 'episode') : tx('No episodes marked')}</span></div>
        <div className="stat-card"><span>{tx('This year')}</span><b>{duration(thisYear)}</b><span>{tx('since 1 January')}</span></div>
      </div>
      {own && counts.series > 0 && episodes === 0 && (
        <p className="muted">{tx('Mark the episodes you have watched on a series page to add their time.')}</p>
      )}
    </section>
  )
}

/* ================= the page body, the same for me and for others ================= */

export function ProfileShowcase({ profile, own = false, onChange, children }) {
  const { reviews } = profile
  const written = reviews.filter((r) => r.reviewText).slice(0, 3)
  return (
    <>
    {(profile.counts.films > 0 || profile.counts.series > 0) && <WatchTime profile={profile} own={own} />}
    <div className="profile-columns">
      <div>
        <Favorites favorites={profile.favorites} own={own} onChange={onChange} />
        <SectionTitle title={tx('Recent activity')} />
        {reviews.length === 0
          ? <Empty>{tx('Nothing rated yet.')}{own && <> <Link to="/">{tx('Find something to rate')}</Link></>}</Empty>
          : <div className="four">{reviews.slice(0, 4).map((r) => <RatedPoster key={r.reviewId} r={r} />)}</div>}
        {children}
        {written.length > 0 && <SectionTitle title={tx('Recent reviews')} />}
        <div className="review-list">{written.map((r) => <ReviewCard key={r.reviewId} r={r} showTitle onDeleted={onChange} />)}</div>
      </div>
      <aside className="profile-side">
        <Histogram ratings={profile.ratings} average={profile.avgRating} />
        {reviews.length > 0 && <SectionTitle title={tx('Diary')} />}
        <Diary entries={byWatchDate(reviews).slice(0, 8)} />
      </aside>
    </div>
    </>
  )
}
