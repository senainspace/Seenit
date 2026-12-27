import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api, fmtCinemaDay, qs } from '../api.js'
import { useAuth } from '../auth.jsx'
import { Empty, ErrorBox, Loading, Poster, SectionTitle } from '../components/ui.jsx'
import { countryName, myCountry } from '../country.js'
import { usePageTitle } from '../hooks.js'
import { locale, tx } from '../i18n.js'

const FILTER_KEYS = ['q', 'type', 'genre', 'year', 'platform', 'sort', 'page']

export function Scores({ item }) {
  const n = item.reviewCount ?? 0
  return (
    <div className="scores">
      {item.tmdbRating != null && <span className="score" title={tx('TMDB user score (0-10)')}>{tx('TMDB')}{' '}<b>{Number(item.tmdbRating).toFixed(1)}</b></span>}
      {item.avgRating != null && (
        <span className="score" title={tx('Average rating of Seenit users (0.25-5), {0} review{1}', n, n === 1 ? '' : 's')}>
          {tx('Seenit')}{' '}<b>{Number(item.avgRating).toFixed(1)}</b>
        </span>
      )}
    </div>
  )
}

export function TitleCard({ item, compact = false, showDay = false }) {
  return (
    <Link to={`/title/${item.id}`} className={`poster-card ${compact ? 'compact' : ''}`}>
      <div className="poster-frame">
        <Poster url={item.posterUrl} title={item.title} />
      </div>
      <span className="poster-name" title={item.title}>{item.title}</span>
      <div className="poster-meta">
        {showDay ? fmtCinemaDay(item.cinemaDate) : <>{item.year && `${item.year} · `}{item.type === 'series' ? tx('Series') : tx('Movie')}</>}
      </div>
      <Scores item={item} />
    </Link>
  )
}

function PosterRow({ items, showDay }) {
  if (!items) return <Loading />
  if (items.length === 0) return <Empty>{tx('Nothing here yet.')}</Empty>
  return (
    <div className="poster-row">
      {items.map((item) => <TitleCard key={item.id} item={item} compact showDay={showDay} />)}
    </div>
  )
}

export default function Home() {
  const navigate = useNavigate()
  usePageTitle('')
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const filters = Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) || '']))
  const page = Number(filters.page) || 1
  const hasFilters = FILTER_KEYS.some((k) => k !== 'page' && filters[k])

  const [genres, setGenres] = useState([])
  const [genreTiles, setGenreTiles] = useState([])
  const [platforms, setPlatforms] = useState([])
  const [inCinemas, setInCinemas] = useState([])
  const [series, setSeries] = useState(null)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [allGenres, setAllGenres] = useState(false)

  useEffect(() => {
    api('/genres').then(setGenres).catch(() => {})
    api('/genres/featured').then(setGenreTiles).catch(() => {})
    api('/platforms').then(setPlatforms).catch(() => {})
    api(`/content/in-cinemas${qs({ region: myCountry })}`).then(setInCinemas).catch(() => {}) // hidden when empty
    api('/content?type=series&sort=tmdb').then((d) => setSeries(d.items.slice(0, 12))).catch(() => setSeries([]))
  }, [])

  const query = qs(filters)
  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError('')
    api(`/content${query}`)
      .then((d) => !cancelled && setData(d))
      .catch((e) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [query, reload])

  function setFilter(key, value) {
    const next = { ...filters, [key]: value }
    if (key !== 'page') next.page = ''
    setParams(Object.fromEntries(Object.entries(next).filter(([, v]) => v !== '')))
    // new result page: go back to the top of the list
    if (key === 'page') document.querySelector('.page-heading')?.scrollIntoView()
  }

  const clearAll = () => setParams({})
  const sortValue = filters.sort === 'year' ? 'newest' : filters.sort || 'tmdb'
  const shownGenres = allGenres ? genreTiles : genreTiles.slice(0, 6)

  return (
    <div className="page">
      {!hasFilters && (
        <>
          <section className="welcome">
            <h1>{user ? tx('Welcome back, {0}', user.username) : tx('Welcome to Seenit')}</h1>
            {!user && <p>{tx('Track the movies and series you\'ve seen and find what to watch next.')}</p>}
          </section>

          {inCinemas.length > 0 && (
            <>
              <SectionTitle title={<>{tx('In cinemas now')}{' '}{myCountry && <small>{countryName(myCountry)}</small>}</>}
                action={tx('Cinemas near you')} onAction={() => navigate('/cinemas')} />
              <PosterRow items={inCinemas} showDay />
            </>
          )}

          {genreTiles.length > 0 && (
            <>
              <SectionTitle title={tx('Browse by genre')} />
              <div className="genre-grid">
                {shownGenres.map((g) => (
                  <button key={g.id} className="genre-card" onClick={() => setFilter('genre', String(g.id))}
                    title={tx('{0} titles', g.titleCount.toLocaleString(locale))}>
                    <b>{tx(g.name)}<small>{tx('{0} titles', g.titleCount.toLocaleString(locale))}</small></b>
                    {g.posterUrl && <img src={g.posterUrl} alt={g.posterTitle || ''} />}
                  </button>
                ))}
              </div>
              {genreTiles.length > 6 && (
                <button className="see-more" onClick={() => setAllGenres(!allGenres)}>
                  {allGenres ? tx('Show less') : tx('See more genres')}
                </button>
              )}
            </>
          )}

          <SectionTitle title={tx('Series to track')} action={tx('See all')} onAction={() => setParams({ type: 'series', sort: 'tmdb' })} />
          <PosterRow items={series} />
        </>
      )}

      <div className="page-heading">
        <div>
          <h1>{filters.q ? tx('Results for “{0}”', filters.q) : hasFilters ? tx('Filtered titles') : tx('All titles')}</h1>
        </div>
        {data && !loading && (
          <strong>
            {tx('{0}{1} title{2}{3}', data.items.length, data.hasMore ? '+' : '', data.items.length === 1 ? '' : 's', page > 1 ? tx(' · page {0}', page) : '')}
          </strong>
        )}
      </div>

      <div className="filterbar">
        <label>{tx('Type')}
          <select value={filters.type} onChange={(e) => setFilter('type', e.target.value)}>
            <option value="">{tx('All types')}</option>
            <option value="movie">{tx('Movies')}</option>
            <option value="series">{tx('Series')}</option>
          </select>
        </label>
        <label>{tx('Genre')}
          <select value={filters.genre} onChange={(e) => setFilter('genre', e.target.value)}>
            <option value="">{tx('All genres')}</option>
            {genres.map((g) => <option key={g.id} value={g.id}>{tx(g.name)}</option>)}
          </select>
        </label>
        <label>{tx('Platform')}
          <select value={filters.platform} onChange={(e) => setFilter('platform', e.target.value)}>
            <option value="">{tx('All platforms')}</option>
            {platforms.map((p) => <option key={p.id} value={p.id}>{tx(p.name)}</option>)}
          </select>
        </label>
        <label>{tx('Year')}
          <input
            type="number" min="1888" max="2100" placeholder={tx('Any')}
            value={filters.year} onChange={(e) => setFilter('year', e.target.value)}
          />
        </label>
        <label>{tx('Sort by')}
          <select value={sortValue} onChange={(e) => setFilter('sort', e.target.value === 'tmdb' && !filters.q ? '' : e.target.value)}>
            <option value="tmdb">{tx('TMDB score (high to low)')}</option>
            <option value="votes">{tx('Most voted')}</option>
            <option value="newest">{tx('Newest')}</option>
            <option value="title">{tx('Title A–Z')}</option>
            <option value="rating">{tx('Seenit rating (users)')}</option>
          </select>
        </label>
        {hasFilters && <button className="btn btn-ghost btn-sm" onClick={clearAll}>{tx('Clear filters')}</button>}
      </div>

      {loading && <Loading text={tx('Loading titles…')} />}
      {!loading && error && <ErrorBox message={error} onRetry={() => setReload((r) => r + 1)} />}
      {!loading && !error && data && data.items.length === 0 && (
        <Empty>
          {tx('No titles match your search.')}
          {hasFilters && <button className="btn btn-ghost btn-sm" onClick={clearAll}>{tx('Clear filters')}</button>}
        </Empty>
      )}
      {!loading && !error && data && data.items.length > 0 && (
        <>
          <div className="poster-grid">
            {data.items.map((item) => <TitleCard key={item.id} item={item} />)}
          </div>
          {(page > 1 || data.hasMore) && (
            <div className="pager">
              <button className="btn btn-ghost" disabled={page <= 1}
                onClick={() => setFilter('page', page - 1 > 1 ? String(page - 1) : '')}>
                {tx('Previous')}
              </button>
              <span className="muted">{tx('Page {0}', page)}</span>
              <button className="btn btn-ghost" disabled={!data.hasMore} onClick={() => setFilter('page', String(page + 1))}>
                {tx('Next')}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
