import { useCallback, useEffect, useState } from 'react'
import { Link, Outlet, useLocation, useOutletContext } from 'react-router-dom'
import { api, fmtDate, fmtDateTime, qs } from '../api.js'
import { useAuth } from '../auth.jsx'
import { BackLink, Empty, ErrorBox, Loading, PageHeading, StaticStars, SubNav, SuccessBox, TypeBadge } from '../components/ui.jsx'

const EMPTY_FORM = {
  title: '', type: 'movie', releaseYear: '', durationMin: '', platformId: '',
  posterUrl: '', description: '', genreIds: [], episodes: [],
}

const toInt = (v) => (v === '' || v === null || v === undefined ? null : Number(v))

/* ---------------- Titles ---------------- */

function TitleForm({ editId, genres, platforms, onDone, onCancel }) {
  const [form, setForm] = useState(EMPTY_FORM)
  const [existingEpisodes, setExistingEpisodes] = useState([])
  const [newEp, setNewEp] = useState({ seasonNo: '', episodeNo: '', title: '', durationMin: '' })
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(false)

  const loadExisting = useCallback(async () => {
    if (!editId) return
    setLoading(true)
    try {
      const t = await api(`/content/${editId}`)
      setForm({
        title: t.title, type: t.type, releaseYear: t.year ?? '', durationMin: t.durationMin ?? '',
        platformId: String(t.platformId), posterUrl: t.posterUrl || '', description: t.description || '',
        genreIds: t.genres.map((g) => g.id), episodes: [],
      })
      setExistingEpisodes((t.seasons || []).flatMap((s) => s.episodes))
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [editId])

  useEffect(() => {
    setForm(EMPTY_FORM)
    setExistingEpisodes([])
    setError('')
    setNotice('')
    loadExisting()
  }, [loadExisting])

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  function toggleGenre(id) {
    setForm({
      ...form,
      genreIds: form.genreIds.includes(id) ? form.genreIds.filter((g) => g !== id) : [...form.genreIds, id],
    })
  }

  function addEpisodeRow() {
    const last = form.episodes[form.episodes.length - 1]
    const row = last
      ? { seasonNo: last.seasonNo, episodeNo: String(Number(last.episodeNo || 0) + 1), title: '', durationMin: last.durationMin }
      : { seasonNo: '1', episodeNo: '1', title: '', durationMin: '' }
    setForm({ ...form, episodes: [...form.episodes, row] })
  }

  function setEpisode(i, k, v) {
    const episodes = form.episodes.map((ep, j) => (j === i ? { ...ep, [k]: v } : ep))
    setForm({ ...form, episodes })
  }

  async function submit(e) {
    e.preventDefault()
    setError('')
    setNotice('')
    if (!form.title.trim()) return setError('Title is required.')
    if (!form.platformId) return setError('Please choose a platform.')
    const body = {
      title: form.title.trim(),
      type: form.type,
      releaseYear: toInt(form.releaseYear),
      durationMin: form.type === 'movie' ? toInt(form.durationMin) : null,
      platformId: Number(form.platformId),
      posterUrl: form.posterUrl.trim() || null,
      description: form.description.trim() || null,
      genreIds: form.genreIds,
    }
    if (!editId && form.type === 'series') {
      body.episodes = form.episodes.map((ep) => ({
        seasonNo: toInt(ep.seasonNo), episodeNo: toInt(ep.episodeNo),
        title: ep.title.trim() || null, durationMin: toInt(ep.durationMin),
      }))
    }
    setBusy(true)
    try {
      if (editId) {
        await api(`/admin/content/${editId}`, { method: 'PUT', body })
        setNotice('Title updated.')
        onDone(false)
      } else {
        const res = await api('/admin/content', { method: 'POST', body })
        setForm(EMPTY_FORM)
        setNotice(`Title created (id ${res.id}).`)
        onDone(false)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function addEpisode(e) {
    e.preventDefault()
    setError('')
    try {
      await api(`/admin/content/${editId}/episodes`, {
        method: 'POST',
        body: {
          seasonNo: toInt(newEp.seasonNo), episodeNo: toInt(newEp.episodeNo),
          title: newEp.title.trim() || null, durationMin: toInt(newEp.durationMin),
        },
      })
      setNewEp({ ...newEp, episodeNo: String(Number(newEp.episodeNo || 0) + 1), title: '' })
      await loadExisting()
    } catch (err) {
      setError(err.message)
    }
  }

  async function deleteEpisode(ep) {
    if (!window.confirm(`Delete S${ep.seasonNo}E${ep.episodeNo}?`)) return
    setError('')
    try {
      await api(`/admin/episodes/${ep.episodeId}`, { method: 'DELETE' })
      await loadExisting()
    } catch (err) {
      setError(err.message)
    }
  }

  if (loading) return <div className="panel"><Loading /></div>

  return (
    <div className="panel">
      <div className="panel-head">
        <h2>{editId ? `Edit title #${editId}` : 'Add a title'}</h2>
        {editId && <button className="btn btn-ghost btn-sm" onClick={onCancel}>+ New title instead</button>}
      </div>
      <SuccessBox message={notice} />
      <ErrorBox message={error} />
      <form onSubmit={submit} noValidate>
        <div className="field">
          <label>Title *</label>
          <input value={form.title} onChange={set('title')} maxLength={200} />
        </div>
        <div className="form-row">
          <div className="field">
            <label>Type *</label>
            <select value={form.type} onChange={set('type')} disabled={!!editId}>
              <option value="movie">Movie</option>
              <option value="series">Series</option>
            </select>
          </div>
          <div className="field">
            <label>Release year</label>
            <input type="number" min="1888" max="2100" value={form.releaseYear} onChange={set('releaseYear')} />
          </div>
          {form.type === 'movie' && (
            <div className="field">
              <label>Duration (min)</label>
              <input type="number" min="1" value={form.durationMin} onChange={set('durationMin')} />
            </div>
          )}
          <div className="field">
            <label>Platform *</label>
            <select value={form.platformId} onChange={set('platformId')}>
              <option value="">Choose…</option>
              {platforms.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
        </div>
        <div className="field">
          <label>Genres</label>
          <div className="checks">
            {genres.map((g) => (
              <label key={g.id}>
                <input type="checkbox" checked={form.genreIds.includes(g.id)} onChange={() => toggleGenre(g.id)} />
                {g.name}
              </label>
            ))}
          </div>
        </div>
        <div className="field">
          <label>Poster URL</label>
          <input value={form.posterUrl} onChange={set('posterUrl')} placeholder="https://image.tmdb.org/t/p/w342/…" />
        </div>
        <div className="field">
          <label>Description</label>
          <textarea value={form.description} onChange={set('description')} />
        </div>

        {!editId && form.type === 'series' && (
          <div className="field">
            <label>Episodes (saved together with the series in one transaction)</label>
            {form.episodes.map((ep, i) => (
              <div className="ep-row" key={i}>
                <input type="number" min="1" placeholder="Season" value={ep.seasonNo} onChange={(e) => setEpisode(i, 'seasonNo', e.target.value)} />
                <input type="number" min="1" placeholder="Ep." value={ep.episodeNo} onChange={(e) => setEpisode(i, 'episodeNo', e.target.value)} />
                <input placeholder="Episode title" value={ep.title} onChange={(e) => setEpisode(i, 'title', e.target.value)} />
                <input type="number" min="1" placeholder="Min" value={ep.durationMin} onChange={(e) => setEpisode(i, 'durationMin', e.target.value)} />
                <button type="button" className="btn btn-danger btn-sm" onClick={() => setForm({ ...form, episodes: form.episodes.filter((_, j) => j !== i) })}>✕</button>
              </div>
            ))}
            <div><button type="button" className="btn btn-ghost btn-sm" onClick={addEpisodeRow}>+ Add episode</button></div>
          </div>
        )}

        <div className="form-actions">
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : editId ? 'Save changes' : 'Create title'}</button>
        </div>
      </form>

      {editId && form.type === 'series' && (
        <div style={{ marginTop: 24 }}>
          <h3>Episodes</h3>
          {existingEpisodes.length === 0 && <p className="muted">No episodes yet.</p>}
          <ul className="small-list">
            {existingEpisodes.map((ep) => (
              <li key={ep.episodeId}>
                <span><span className="muted">S{ep.seasonNo}E{ep.episodeNo}</span> {ep.title || '(untitled)'}</span>
                <button className="btn btn-danger btn-sm" onClick={() => deleteEpisode(ep)}>Delete</button>
              </li>
            ))}
          </ul>
          <form className="ep-row" style={{ marginTop: 12 }} onSubmit={addEpisode} noValidate>
            <input type="number" min="1" placeholder="Season" value={newEp.seasonNo} onChange={(e) => setNewEp({ ...newEp, seasonNo: e.target.value })} />
            <input type="number" min="1" placeholder="Ep." value={newEp.episodeNo} onChange={(e) => setNewEp({ ...newEp, episodeNo: e.target.value })} />
            <input placeholder="Episode title" value={newEp.title} onChange={(e) => setNewEp({ ...newEp, title: e.target.value })} />
            <input type="number" min="1" placeholder="Min" value={newEp.durationMin} onChange={(e) => setNewEp({ ...newEp, durationMin: e.target.value })} />
            <button className="btn btn-primary btn-sm">Add</button>
          </form>
        </div>
      )}
    </div>
  )
}

function TitlesTab({ genres, platforms }) {
  const [q, setQ] = useState('')
  const [search, setSearch] = useState('')
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')
  const [editId, setEditId] = useState(null)
  const [hasMore, setHasMore] = useState(false)

  const load = useCallback(async () => {
    setError('')
    try {
      const d = await api(`/content${qs({ q: search })}`)
      setItems(d.items)
      setHasMore(d.hasMore)
    } catch (err) {
      setError(err.message)
    }
  }, [search])

  useEffect(() => { load() }, [load])

  async function remove(item) {
    if (!window.confirm(`Delete "${item.title}"? Its episodes, reviews and watchlist entries will also be deleted.`)) return
    setError('')
    try {
      await api(`/admin/content/${item.id}`, { method: 'DELETE' })
      if (editId === item.id) setEditId(null)
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="admin-grid">
      <div className="panel">
        <div className="panel-head"><h2>Titles</h2></div>
        <form className="toolbar" noValidate onSubmit={(e) => { e.preventDefault(); setSearch(q.trim()) }}>
          <input placeholder="Search by title…" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn btn-ghost btn-sm">Search</button>
        </form>
        <ErrorBox message={error} />
        {hasMore && <p className="muted">Showing the first {items.length} titles. Search by title to find others.</p>}
        {!items && !error && <Loading />}
        {items && items.length === 0 && <Empty>No titles found.</Empty>}
        {items && items.length > 0 && (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Title</th><th>Type</th><th>Year</th><th></th></tr></thead>
              <tbody>
                {items.map((it) => (
                  <tr key={it.id}>
                    <td><Link to={`/title/${it.id}`}>{it.title}</Link><div className="muted" style={{ fontSize: '0.8rem' }}>{it.platform}</div></td>
                    <td><TypeBadge type={it.type} /></td>
                    <td>{it.year}</td>
                    <td className="actions">
                      <button className="btn btn-ghost btn-sm" onClick={() => { setEditId(it.id); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>Edit</button>{' '}
                      <button className="btn btn-danger btn-sm" onClick={() => remove(it)}>Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <TitleForm
        editId={editId}
        genres={genres}
        platforms={platforms}
        onDone={() => load()}
        onCancel={() => setEditId(null)}
      />
    </div>
  )
}

/* ---------------- Genres / Platforms ---------------- */

function GenresTab({ genres, reload }) {
  const [name, setName] = useState('')
  const [error, setError] = useState('')

  async function add(e) {
    e.preventDefault()
    setError('')
    if (!name.trim()) return setError('Please enter a genre name.')
    try {
      await api('/admin/genres', { method: 'POST', body: { name: name.trim() } })
      setName('')
      reload()
    } catch (err) {
      setError(err.message)
    }
  }

  async function remove(g) {
    if (!window.confirm(`Delete genre "${g.name}"? It will be removed from all titles.`)) return
    setError('')
    try {
      await api(`/admin/genres/${g.id}`, { method: 'DELETE' })
      reload()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="panel" style={{ maxWidth: 640 }}>
      <h2>Genres</h2>
      <form className="toolbar" noValidate onSubmit={add}>
        <input placeholder="New genre name" value={name} maxLength={50} onChange={(e) => setName(e.target.value)} />
        <button className="btn btn-primary btn-sm">Add genre</button>
      </form>
      <ErrorBox message={error} />
      {genres.length === 0 && <Empty>No genres yet.</Empty>}
      <ul className="small-list">
        {genres.map((g) => (
          <li key={g.id}>
            <span>{g.name}</span>
            <button className="btn btn-danger btn-sm" onClick={() => remove(g)}>Delete</button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function PlatformsTab({ platforms, reload }) {
  const [name, setName] = useState('')
  const [website, setWebsite] = useState('')
  const [error, setError] = useState('')

  async function add(e) {
    e.preventDefault()
    setError('')
    if (!name.trim()) return setError('Please enter a platform name.')
    try {
      await api('/admin/platforms', { method: 'POST', body: { name: name.trim(), website: website.trim() || null } })
      setName('')
      setWebsite('')
      reload()
    } catch (err) {
      setError(err.message)
    }
  }

  async function remove(p) {
    if (!window.confirm(`Delete platform "${p.name}"?`)) return
    setError('')
    try {
      await api(`/admin/platforms/${p.id}`, { method: 'DELETE' })
      reload()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="panel" style={{ maxWidth: 820 }}>
      <h2>Platforms</h2>
      <form className="toolbar" noValidate onSubmit={add}>
        <input placeholder="Platform name" value={name} maxLength={50} onChange={(e) => setName(e.target.value)} />
        <input placeholder="Website (optional)" value={website} onChange={(e) => setWebsite(e.target.value)} />
        <button className="btn btn-primary btn-sm">Add platform</button>
      </form>
      <ErrorBox message={error} />
      {platforms.length === 0 && <Empty>No platforms yet.</Empty>}
      {platforms.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Name</th><th>Website</th><th>Titles</th><th></th></tr></thead>
            <tbody>
              {platforms.map((p) => (
                <tr key={p.id}>
                  <td>{p.name}</td>
                  <td>{p.website ? <a href={p.website} target="_blank" rel="noreferrer">{p.website}</a> : <span className="muted">—</span>}</td>
                  <td>{p.titleCount}</td>
                  <td className="actions"><button className="btn btn-danger btn-sm" onClick={() => remove(p)}>Delete</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

/* ---------------- Reviews ---------------- */

function ReviewsTab() {
  const [q, setQ] = useState('')
  const [search, setSearch] = useState('')
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      setItems(await api(`/admin/reviews${qs({ q: search })}`))
    } catch (err) {
      setError(err.message)
    }
  }, [search])

  useEffect(() => { load() }, [load])

  async function remove(r) {
    if (!window.confirm(`Delete ${r.username}'s review of "${r.title}"?`)) return
    try {
      await api(`/admin/reviews/${r.reviewId}`, { method: 'DELETE' })
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="panel">
      <h2>Reviews</h2>
      <form className="toolbar" noValidate onSubmit={(e) => { e.preventDefault(); setSearch(q.trim()) }}>
        <input placeholder="Search by title…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn btn-ghost btn-sm">Search</button>
      </form>
      <ErrorBox message={error} />
      {!items && !error && <Loading />}
      {items && items.length === 0 && <Empty>No reviews found.</Empty>}
      {items && items.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Title</th><th>User</th><th>Rating</th><th>Review</th><th className="nowrap">Date</th><th></th></tr></thead>
            <tbody>
              {items.map((r) => (
                <tr key={r.reviewId}>
                  <td><Link to={`/title/${r.contentId}`}>{r.title}</Link></td>
                  <td>{r.username}</td>
                  <td className="nowrap"><StaticStars value={r.rating} /></td>
                  <td>{r.reviewText || <span className="muted">—</span>}</td>
                  <td className="nowrap">{fmtDate(r.createdAt)}</td>
                  <td className="actions"><button className="btn btn-danger btn-sm" onClick={() => remove(r)}>Delete</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

/* ---------------- Query log ---------------- */

function QueryLogTab() {
  const [limit, setLimit] = useState('200')
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setRows(await api(`/admin/logs?limit=${limit}`))
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [limit])

  useEffect(() => { load() }, [load])

  return (
    <div className="panel">
      <div className="panel-head">
        <div>
          <h2>Query Log</h2>
          <span className="muted">Every SQL statement executed by the API (table <code>query_log</code>), newest first.</span>
        </div>
        <div className="toolbar" style={{ margin: 0 }}>
          <select value={limit} onChange={(e) => setLimit(e.target.value)} aria-label="Rows">
            <option value="50">Last 50</option>
            <option value="200">Last 200</option>
            <option value="1000">Last 1000</option>
          </select>
          <button className="btn btn-primary btn-sm" onClick={load} disabled={loading}>
            {loading ? 'Refreshing…' : '↻ Refresh'}
          </button>
        </div>
      </div>
      <ErrorBox message={error} />
      {!rows && loading && <Loading />}
      {rows && rows.length === 0 && <Empty>The log is empty.</Empty>}
      {rows && rows.length > 0 && (
        <div className="table-wrap" style={{ maxHeight: '70vh' }}>
          <table className="log-table">
            <thead><tr><th>ID</th><th className="nowrap">Executed at</th><th>SQL</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.logId}>
                  <td>{r.logId}</td>
                  <td className="nowrap">{fmtDateTime(r.executedAt)}</td>
                  <td><pre className="sql">{r.sqlText}</pre></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

/* ---------------- Layout: /admin/* ---------------- */

export function AdminLayout() {
  const { user } = useAuth()
  const location = useLocation()
  const [genres, setGenres] = useState([])
  const [platforms, setPlatforms] = useState([])
  const [error, setError] = useState('')

  const loadLookups = useCallback(async () => {
    try {
      const [g, p] = await Promise.all([api('/genres'), api('/platforms')])
      setGenres(g)
      setPlatforms(p)
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    if (user?.role === 'admin') loadLookups()
  }, [user, loadLookups])

  if (!user || user.role !== 'admin') {
    return (
      <div className="page denied">
        <div className="code">403</div>
        <h1>Admins only</h1>
        <p className="muted">You need an administrator account to open the admin panel.</p>
        {!user && <Link className="btn btn-primary" to={`/login?next=${encodeURIComponent(location.pathname)}`}>Log in</Link>}
      </div>
    )
  }

  const isOverview = location.pathname.replace(/\/$/, '') === '/admin'
  return (
    <div className="page">
      {isOverview ? <BackLink to="/">Back to search</BackLink> : <BackLink to="/admin">Back to admin overview</BackLink>}
      <PageHeading
        eyebrow="Administrator"
        title="Admin panel"
        subtitle="Manage the catalogue, moderate reviews and inspect every SQL query."
      />
      <ErrorBox message={error} onRetry={loadLookups} />
      <SubNav
        label="Admin sections"
        items={[
          { to: '/admin', label: 'Overview', end: true },
          { to: '/admin/titles', label: 'Titles' },
          { to: '/admin/genres', label: 'Genres', count: genres.length },
          { to: '/admin/platforms', label: 'Platforms', count: platforms.length },
          { to: '/admin/reviews', label: 'Reviews' },
          { to: '/admin/logs', label: 'Query Log' },
        ]}
      />
      <Outlet context={{ genres, platforms, reloadLookups: loadLookups }} />
    </div>
  )
}

/* ---------------- /admin ---------------- */

export function AdminOverview() {
  const [s, setS] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      setS(await api('/admin/stats'))
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => { load() }, [load])

  if (error) return <ErrorBox message={error} onRetry={load} />
  if (!s) return <Loading />

  const cards = [
    { label: 'Movies', value: s.movies, to: '/admin/titles' },
    { label: 'Series', value: s.series, to: '/admin/titles' },
    { label: 'Episodes', value: s.episodes, to: '/admin/titles' },
    { label: 'Genres', value: s.genres, to: '/admin/genres' },
    { label: 'Platforms', value: s.platforms, to: '/admin/platforms' },
    { label: 'Reviews', value: s.reviews, to: '/admin/reviews' },
    { label: 'Users', value: s.users },
    { label: 'Watchlist entries', value: s.watchlistEntries },
    { label: 'Watched episodes', value: s.watchedEpisodes },
    { label: 'Logged SQL queries', value: s.loggedQueries, to: '/admin/logs' },
  ]
  return (
    <div className="subpage">
      <div className="stat-grid">
        {cards.map((c) => {
          const body = <><b>{Number(c.value).toLocaleString('en-US')}</b><span>{c.label}</span></>
          return c.to
            ? <Link key={c.label} to={c.to} className="stat-card">{body}</Link>
            : <div key={c.label} className="stat-card">{body}</div>
        })}
      </div>
      <p className="muted" style={{ marginTop: 18 }}>
        Last SQL query logged: {s.lastQueryAt ? fmtDateTime(s.lastQueryAt) : '—'}
      </p>
    </div>
  )
}

/* ---------------- route wrappers ---------------- */

export function AdminTitles() {
  const { genres, platforms } = useOutletContext()
  return <TitlesTab genres={genres} platforms={platforms} />
}

export function AdminGenres() {
  const { genres, reloadLookups } = useOutletContext()
  return <GenresTab genres={genres} reload={reloadLookups} />
}

export function AdminPlatforms() {
  const { platforms, reloadLookups } = useOutletContext()
  return <PlatformsTab platforms={platforms} reload={reloadLookups} />
}

export function AdminReviews() {
  return <ReviewsTab />
}

export function AdminLogs() {
  return <QueryLogTab />
}
