import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, qs } from '../api.js'
import { useAuth } from '../auth.jsx'
import { Empty, ErrorBox, Loading, Poster, SectionTitle, TypeBadge } from '../components/ui.jsx'

const FILTER_KEYS = ['q', 'type', 'genre', 'year', 'platform', 'sort', 'page']

export function Scores({ item, compact = false }) {
  const n = item.reviewCount ?? 0
  return (
    <div className="scores">
      <span className="score score-tmdb" title="TMDB user score (0-10)">
        TMDB {item.tmdbRating !== null && item.tmdbRating !== undefined ? Number(item.tmdbRating).toFixed(1) : '–'}
      </span>
      <span className="score score-seenit" title="Average rating of Seenit users (1-5)">
        <span className="star">★</span> Seenit {item.avgRating !== null && item.avgRating !== undefined ? Number(item.avgRating).toFixed(1) : '–'}
        <span className="muted"> ({n}{compact ? '' : ` review${n === 1 ? '' : 's'}`})</span>
      </span>
    </div>
  )
}

export function TitleCard({ item, compact = false }) {
  return (
    <Link to={`/title/${item.id}`} className={`poster-card ${compact ? 'compact' : ''}`}>
      <div className="poster-frame">
        <Poster url={item.posterUrl} title={item.title} />
        {!compact && <span className="poster-platform">{item.platform}</span>}
      </div>
      <span className="poster-name" title={item.title}>{item.title}</span>
      <div className="poster-meta">
        <span>{item.year || '—'}</span>
        <TypeBadge type={item.type} />
      </div>
      <Scores item={item} compact={compact} />
    </Link>
  )
}

function PosterRow({ items }) {
  if (!items) return <Loading />
  if (items.length === 0) return <Empty>Nothing here yet.</Empty>
  return (
    <div className="poster-row">
      {items.map((item) => <TitleCard key={item.id} item={item} compact />)}
    </div>
  )
}

export default function Home() {
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const filters = Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) || '']))
  const page = Number(filters.page) || 1
  const hasFilters = FILTER_KEYS.some((k) => k !== 'page' && filters[k])

  const [genres, setGenres] = useState([])
  const [genreTiles, setGenreTiles] = useState([])
  const [platforms, setPlatforms] = useState([])
  const [topRated, setTopRated] = useState(null)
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
    api('/content?sort=tmdb').then((d) => setTopRated(d.items.slice(0, 12))).catch(() => setTopRated([]))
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
            <h1>{user ? `Welcome back, ${user.username}!` : 'Welcome to Seenit'}</h1>
            <p>Track the movies and series you've seen and find what to watch next.</p>
          </section>

          {genreTiles.length > 0 && (
            <>
              <SectionTitle title="Browse by genre" />
              <div className="genre-grid">
                {shownGenres.map((g) => (
                  <button key={g.id} className="genre-card" onClick={() => setFilter('genre', String(g.id))}
                    title={`${g.titleCount} titles`}>
                    <b>{g.name}<small>{g.titleCount} titles</small></b>
                    {g.posterUrl && <img src={g.posterUrl} alt={g.posterTitle || ''} />}
                  </button>
                ))}
              </div>
              {genreTiles.length > 6 && (
                <button className="see-more" onClick={() => setAllGenres(!allGenres)}>
                  {allGenres ? 'Show less ︿' : 'See more genres ﹀'}
                </button>
              )}
            </>
          )}

          <SectionTitle title="Top rated on TMDB" action="See all" onAction={() => setFilter('sort', 'tmdb')} />
          <PosterRow items={topRated} />

          <SectionTitle title="Series to track" action="See all" onAction={() => setParams({ type: 'series', sort: 'tmdb' })} />
          <PosterRow items={series} />
        </>
      )}

      <div className="page-heading">
        <div>
          <span className="eyebrow">{hasFilters ? 'Search' : 'Catalogue'}</span>
          <h1>{filters.q ? `Results for “${filters.q}”` : hasFilters ? 'Filtered titles' : 'All titles'}</h1>
        </div>
        {data && !loading && (
          <strong>
            {data.items.length}{data.hasMore ? '+' : ''} title{data.items.length === 1 ? '' : 's'}
            {page > 1 ? ` · page ${page}` : ''}
          </strong>
        )}
      </div>

      <div className="filterbar">
        <label>Type
          <select value={filters.type} onChange={(e) => setFilter('type', e.target.value)}>
            <option value="">All types</option>
            <option value="movie">Movies</option>
            <option value="series">Series</option>
          </select>
        </label>
        <label>Genre
          <select value={filters.genre} onChange={(e) => setFilter('genre', e.target.value)}>
            <option value="">All genres</option>
            {genres.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </label>
        <label>Platform
          <select value={filters.platform} onChange={(e) => setFilter('platform', e.target.value)}>
            <option value="">All platforms</option>
            {platforms.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label>Year
          <input
            type="number" min="1888" max="2100" placeholder="Any"
            value={filters.year} onChange={(e) => setFilter('year', e.target.value)}
          />
        </label>
        <label>Sort by
          <select value={sortValue} onChange={(e) => setFilter('sort', e.target.value === 'tmdb' && !filters.q ? '' : e.target.value)}>
            <option value="tmdb">TMDB score (high to low)</option>
            <option value="votes">Most voted</option>
            <option value="newest">Newest</option>
            <option value="title">Title A–Z</option>
            <option value="rating">Seenit rating (users)</option>
          </select>
        </label>
        {hasFilters && <button className="btn btn-ghost btn-sm" onClick={clearAll}>Clear filters</button>}
      </div>

      {loading && <Loading text="Loading titles…" />}
      {!loading && error && <ErrorBox message={error} onRetry={() => setReload((r) => r + 1)} />}
      {!loading && !error && data && data.items.length === 0 && (
        <Empty>
          No titles match your search.
          {hasFilters && <button className="btn btn-ghost btn-sm" onClick={clearAll}>Clear filters</button>}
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
                ← Previous
              </button>
              <span className="muted">Page {page}</span>
              <button className="btn btn-ghost" disabled={!data.hasMore} onClick={() => setFilter('page', String(page + 1))}>
                Next →
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
