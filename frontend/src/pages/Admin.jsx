import { useCallback, useEffect, useState } from 'react'
import { Link, Outlet, useLocation, useOutletContext } from 'react-router-dom'
import { api, fmtDate, fmtDateTime, qs } from '../api.js'
import { useAuth } from '../auth.jsx'
import { usePageTitle } from '../hooks.js'
import { BackLink, Empty, ErrorBox, Loading, PageHeading, StaticStars, SubNav, SuccessBox, TypeBadge, userPath } from '../components/ui.jsx'
import { locale, tx } from '../i18n.js'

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
    if (!form.title.trim()) return setError(tx('Title is required.'))
    if (!form.platformId) return setError(tx('Please choose a platform.'))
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
        setNotice(tx('Title updated.'))
        onDone(false)
      } else {
        const res = await api('/admin/content', { method: 'POST', body })
        setForm(EMPTY_FORM)
        setNotice(tx('Title created (id {0}).', res.id))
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

  async function addSeason() {
    const seasonNo = Math.max(0, ...existingEpisodes.map((ep) => ep.seasonNo)) + 1
    const episodeCount = toInt(window.prompt(tx('How many episodes does season {0} have?', seasonNo), '10'))
    if (!episodeCount) return
    setError('')
    try {
      await api(`/admin/content/${editId}/seasons`, { method: 'POST', body: { seasonNo, episodeCount, durationMin: toInt(newEp.durationMin) } })
      await loadExisting()
    } catch (err) {
      setError(err.message)
    }
  }

  async function renameEpisode(ep) {
    const title = window.prompt(tx('Title of S{0}E{1}', ep.seasonNo, ep.episodeNo), ep.title || '')
    if (title === null) return
    setError('')
    try {
      await api(`/admin/episodes/${ep.episodeId}`, {
        method: 'PUT', body: { seasonNo: ep.seasonNo, episodeNo: ep.episodeNo, title: title.trim() || null, durationMin: ep.durationMin },
      })
      await loadExisting()
    } catch (err) {
      setError(err.message)
    }
  }

  async function deleteEpisode(ep) {
    if (!window.confirm(tx('Delete S{0}E{1}?', ep.seasonNo, ep.episodeNo))) return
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
        <h2>{editId ? tx('Edit title #{0}', editId) : tx('Add a title')}</h2>
        {editId && <button className="btn btn-ghost btn-sm" onClick={onCancel}>{tx('+ New title instead')}</button>}
      </div>
      <SuccessBox message={notice} />
      <ErrorBox message={error} />
      <form onSubmit={submit} noValidate>
        <div className="field">
          <label>{tx('Title *')}</label>
          <input value={form.title} onChange={set('title')} maxLength={200} />
        </div>
        <div className="form-row">
          <div className="field">
            <label>{tx('Type *')}</label>
            <select value={form.type} onChange={set('type')} disabled={!!editId}>
              <option value="movie">{tx('Movie')}</option>
              <option value="series">{tx('Series')}</option>
            </select>
          </div>
          <div className="field">
            <label>{tx('Release year')}</label>
            <input type="number" min="1888" max="2100" value={form.releaseYear} onChange={set('releaseYear')} />
          </div>
          {form.type === 'movie' && (
            <div className="field">
              <label>{tx('Duration (min)')}</label>
              <input type="number" min="1" value={form.durationMin} onChange={set('durationMin')} />
            </div>
          )}
          <div className="field">
            <label>{tx('Platform *')}</label>
            <select value={form.platformId} onChange={set('platformId')}>
              <option value="">{tx('Choose…')}</option>
              {platforms.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
        </div>
        <div className="field">
          <label>{tx('Genres')}</label>
          <div className="checks">
            {genres.map((g) => (
              <label key={g.id}>
                <input type="checkbox" checked={form.genreIds.includes(g.id)} onChange={() => toggleGenre(g.id)} />
                {tx(g.name)}
              </label>
            ))}
          </div>
        </div>
        <div className="field">
          <label>{tx('Poster URL')}</label>
          <input value={form.posterUrl} onChange={set('posterUrl')} placeholder="https://image.tmdb.org/t/p/w342/…" />
        </div>
        <div className="field">
          <label>{tx('Description')}</label>
          <textarea value={form.description} onChange={set('description')} />
        </div>

        {!editId && form.type === 'series' && (
          <div className="field">
            <label>{tx('Episodes (saved together with the series in one transaction)')}</label>
            {form.episodes.map((ep, i) => (
              <div className="ep-row" key={i}>
                <input type="number" min="1" placeholder={tx('Season')} value={ep.seasonNo} onChange={(e) => setEpisode(i, 'seasonNo', e.target.value)} />
                <input type="number" min="1" placeholder={tx('Ep.')} value={ep.episodeNo} onChange={(e) => setEpisode(i, 'episodeNo', e.target.value)} />
                <input placeholder={tx('Episode title')} value={ep.title} onChange={(e) => setEpisode(i, 'title', e.target.value)} />
                <input type="number" min="1" placeholder={tx('Min')} value={ep.durationMin} onChange={(e) => setEpisode(i, 'durationMin', e.target.value)} />
                <button type="button" className="btn btn-danger btn-sm" onClick={() => setForm({ ...form, episodes: form.episodes.filter((_, j) => j !== i) })}>✕</button>
              </div>
            ))}
            <div><button type="button" className="btn btn-ghost btn-sm" onClick={addEpisodeRow}>{tx('+ Add episode')}</button></div>
          </div>
        )}

        <div className="form-actions">
          <button className="btn btn-primary" disabled={busy}>{busy ? tx('Saving…') : editId ? tx('Save changes') : tx('Create title')}</button>
        </div>
      </form>

      {editId && form.type === 'series' && (
        <div style={{ marginTop: 24 }}>
          <h3>{tx('Episodes')}</h3>
          {existingEpisodes.length === 0 && <p className="muted">{tx('No episodes yet.')}</p>}
          <ul className="small-list">
            {existingEpisodes.map((ep) => (
              <li key={ep.episodeId}>
                <span><span className="muted">S{ep.seasonNo}E{ep.episodeNo}</span> {ep.title || '(untitled)'}</span>
                <span>
                  <button className="btn btn-ghost btn-sm" onClick={() => renameEpisode(ep)}>{tx('Rename')}</button>{' '}
                  <button className="btn btn-danger btn-sm" onClick={() => deleteEpisode(ep)}>{tx('Delete')}</button>
                </span>
              </li>
            ))}
          </ul>
          <form className="ep-row" style={{ marginTop: 12 }} onSubmit={addEpisode} noValidate>
            <input type="number" min="1" placeholder={tx('Season')} value={newEp.seasonNo} onChange={(e) => setNewEp({ ...newEp, seasonNo: e.target.value })} />
            <input type="number" min="1" placeholder={tx('Ep.')} value={newEp.episodeNo} onChange={(e) => setNewEp({ ...newEp, episodeNo: e.target.value })} />
            <input placeholder={tx('Episode title')} value={newEp.title} onChange={(e) => setNewEp({ ...newEp, title: e.target.value })} />
            <input type="number" min="1" placeholder={tx('Min')} value={newEp.durationMin} onChange={(e) => setNewEp({ ...newEp, durationMin: e.target.value })} />
            <button className="btn btn-primary btn-sm">{tx('Add')}</button>
          </form>
          <button className="btn btn-ghost btn-sm" onClick={addSeason}>{tx('+ Add a whole season')}</button>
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
    if (!window.confirm(tx('Delete "{0}"? Its episodes, reviews and watchlist entries will also be deleted.', item.title))) return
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
        <div className="panel-head"><h2>{tx('Titles')}</h2></div>
        <form className="toolbar" noValidate onSubmit={(e) => { e.preventDefault(); setSearch(q.trim()) }}>
          <input placeholder={tx('Search by title…')} value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn btn-ghost btn-sm">{tx('Search')}</button>
        </form>
        <ErrorBox message={error} />
        {hasMore && <p className="muted">{tx('Showing the first {0} titles. Search by title to find others.', items.length)}</p>}
        {!items && !error && <Loading />}
        {items && items.length === 0 && <Empty>{tx('No titles found.')}</Empty>}
        {items && items.length > 0 && (
          <div className="table-wrap">
            <table>
              <thead><tr><th>{tx('Title')}</th><th>{tx('Type')}</th><th>{tx('Year')}</th><th></th></tr></thead>
              <tbody>
                {items.map((it) => (
                  <tr key={it.id}>
                    <td><Link to={`/title/${it.id}`}>{it.title}</Link><div className="muted" style={{ fontSize: '0.8rem' }}>{tx(it.platform)}</div></td>
                    <td><TypeBadge type={it.type} /></td>
                    <td>{it.year}</td>
                    <td className="actions">
                      <button className="btn btn-ghost btn-sm" onClick={() => { setEditId(it.id); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>{tx('Edit')}</button>{' '}
                      <button className="btn btn-danger btn-sm" onClick={() => remove(it)}>{tx('Delete')}</button>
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
    if (!name.trim()) return setError(tx('Please enter a genre name.'))
    try {
      await api('/admin/genres', { method: 'POST', body: { name: name.trim() } })
      setName('')
      reload()
    } catch (err) {
      setError(err.message)
    }
  }

  async function remove(g) {
    if (!window.confirm(tx('Delete genre "{0}"? It will be removed from all titles.', g.name))) return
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
      <h2>{tx('Genres')}</h2>
      <form className="toolbar" noValidate onSubmit={add}>
        <input placeholder={tx('New genre name')} value={name} maxLength={50} onChange={(e) => setName(e.target.value)} />
        <button className="btn btn-primary btn-sm">{tx('Add genre')}</button>
      </form>
      <ErrorBox message={error} />
      {genres.length === 0 && <Empty>{tx('No genres yet.')}</Empty>}
      <ul className="small-list">
        {genres.map((g) => (
          <li key={g.id}>
            <span>{tx(g.name)}</span>
            <button className="btn btn-danger btn-sm" onClick={() => remove(g)}>{tx('Delete')}</button>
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
    if (!name.trim()) return setError(tx('Please enter a platform name.'))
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
    if (!window.confirm(tx('Delete platform "{0}"?', p.name))) return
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
      <h2>{tx('Platforms')}</h2>
      <form className="toolbar" noValidate onSubmit={add}>
        <input placeholder={tx('Platform name')} value={name} maxLength={50} onChange={(e) => setName(e.target.value)} />
        <input placeholder={tx('Website (optional)')} value={website} onChange={(e) => setWebsite(e.target.value)} />
        <button className="btn btn-primary btn-sm">{tx('Add platform')}</button>
      </form>
      <ErrorBox message={error} />
      {platforms.length === 0 && <Empty>{tx('No platforms yet.')}</Empty>}
      {platforms.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead><tr><th>{tx('Name')}</th><th>{tx('Website')}</th><th>{tx('Titles')}</th><th></th></tr></thead>
            <tbody>
              {platforms.map((p) => (
                <tr key={p.id}>
                  <td>{p.name}</td>
                  <td>{p.website ? <a href={p.website} target="_blank" rel="noreferrer">{p.website}</a> : <span className="muted">—</span>}</td>
                  <td>{p.titleCount.toLocaleString(locale)}</td>
                  <td className="actions"><button className="btn btn-danger btn-sm" onClick={() => remove(p)}>{tx('Delete')}</button></td>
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
    if (!window.confirm(tx('Delete {0}\'s review of "{1}"?', r.username, r.title))) return
    try {
      await api(`/admin/reviews/${r.reviewId}`, { method: 'DELETE' })
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="panel">
      <h2>{tx('Reviews')}</h2>
      <form className="toolbar" noValidate onSubmit={(e) => { e.preventDefault(); setSearch(q.trim()) }}>
        <input placeholder={tx('Search by title…')} value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn btn-ghost btn-sm">{tx('Search')}</button>
      </form>
      <ErrorBox message={error} />
      {!items && !error && <Loading />}
      {items && items.length === 0 && <Empty>{tx('No reviews found.')}</Empty>}
      {items && items.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead><tr><th>{tx('Title')}</th><th>{tx('User')}</th><th>{tx('Rating')}</th><th>{tx('Review')}</th><th className="nowrap">{tx('Date')}</th><th></th></tr></thead>
            <tbody>
              {items.map((r) => (
                <tr key={r.reviewId}>
                  <td><Link to={`/title/${r.contentId}`}>{r.title}</Link></td>
                  <td>{r.username}</td>
                  <td className="nowrap"><StaticStars value={r.rating} /></td>
                  <td>{r.reviewText || <span className="muted">—</span>}</td>
                  <td className="nowrap">{fmtDate(r.createdAt)}</td>
                  <td className="actions"><button className="btn btn-danger btn-sm" onClick={() => remove(r)}>{tx('Delete')}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

/* ---------------- Users ---------------- */

function UsersTab() {
  const { user } = useAuth()
  const [q, setQ] = useState('')
  const [search, setSearch] = useState('')
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      setItems(await api(`/admin/users${qs({ q: search })}`))
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }, [search])

  useEffect(() => { load() }, [load])

  async function act(question, path, options) {
    if (!window.confirm(question)) return
    try {
      await api(path, options)
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="panel">
      <h2>{tx('Users')}</h2>
      <form className="toolbar" noValidate onSubmit={(e) => { e.preventDefault(); setSearch(q.trim()) }}>
        <input placeholder={tx('Search by username or email…')} aria-label={tx('Search by username or email')} value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn btn-ghost btn-sm">{tx('Search')}</button>
      </form>
      <ErrorBox message={error} />
      {!items && !error && <Loading />}
      {items && items.length === 0 && <Empty>{tx('No users found.')}</Empty>}
      {items && items.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead><tr><th>{tx('Username')}</th><th>{tx('Email')}</th><th>{tx('Role')}</th><th>{tx('Reviews')}</th><th>{tx('Joined')}</th><th></th></tr></thead>
            <tbody>
              {items.map((u) => {
                const admin = u.role === 'admin'
                return (
                  <tr key={u.userId}>
                    <td><Link to={userPath(u.username)}>{u.username}</Link></td>
                    <td>{u.email}</td>
                    <td>{admin ? tx('Administrator') : tx('Member')}</td>
                    <td>{u.reviewCount}</td>
                    <td className="nowrap">{fmtDate(u.joinDate)}</td>
                    <td className="actions">
                      {u.userId !== user.userId && (
                        <>
                          <button className="btn btn-ghost btn-sm" onClick={() => act(
                            admin ? tx('Remove administrator rights from {0}?', u.username) : tx('Make {0} an administrator?', u.username),
                            `/admin/users/${u.userId}/role`, { method: 'PUT', body: { role: admin ? 'member' : 'admin' } })}>
                            {admin ? tx('Make member') : tx('Make admin')}
                          </button>{' '}
                          <button className="btn btn-danger btn-sm" onClick={() => act(
                            tx('Delete {0}? All reviews and messages of this user will also be deleted.', u.username),
                            `/admin/users/${u.userId}`, { method: 'DELETE' })}>{tx('Delete')}</button>
                        </>
                      )}
                    </td>
                  </tr>
                )
              })}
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
          <h2>{tx('Query Log')}</h2>
          <span className="muted">{tx('Every SQL statement executed by the API (table')}{' '}<code>query_log</code>{tx('), newest first.')}</span>
        </div>
        <div className="toolbar" style={{ margin: 0 }}>
          <select value={limit} onChange={(e) => setLimit(e.target.value)} aria-label={tx('Rows')}>
            <option value="50">{tx('Last 50')}</option>
            <option value="200">{tx('Last 200')}</option>
            <option value="1000">{tx('Last 1000')}</option>
          </select>
          <button className="btn btn-primary btn-sm" onClick={load} disabled={loading}>
            {loading ? tx('Refreshing…') : '↻ Refresh'}
          </button>
        </div>
      </div>
      <ErrorBox message={error} />
      {!rows && loading && <Loading />}
      {rows && rows.length === 0 && <Empty>{tx('The log is empty.')}</Empty>}
      {rows && rows.length > 0 && (
        <div className="table-wrap" style={{ maxHeight: '70vh' }}>
          <table className="log-table">
            <thead><tr><th>{tx('ID')}</th><th className="nowrap">{tx('Executed at')}</th><th>{tx('SQL')}</th></tr></thead>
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
  usePageTitle(tx('Admin'))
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
        <h1>{tx('Admins only')}</h1>
        <p className="muted">{tx('You need an administrator account to open the admin panel.')}</p>
        {!user && <Link className="btn btn-primary" to={`/login?next=${encodeURIComponent(location.pathname)}`}>{tx('Log in')}</Link>}
      </div>
    )
  }

  const isOverview = location.pathname.replace(/\/$/, '') === '/admin'
  return (
    <div className="page">
      {isOverview ? <BackLink to="/" /> : <BackLink to="/admin" />}
      <PageHeading
        eyebrow={tx('Administrator')}
        title={tx('Admin panel')}
        subtitle={tx('Manage the catalogue, moderate reviews and inspect every SQL query.')}
      />
      <ErrorBox message={error} onRetry={loadLookups} />
      <SubNav
        label={tx('Admin sections')}
        items={[
          { to: '/admin', label: tx('Overview'), end: true },
          { to: '/admin/titles', label: tx('Titles') },
          { to: '/admin/genres', label: tx('Genres'), count: genres.length },
          { to: '/admin/platforms', label: tx('Platforms'), count: platforms.length },
          { to: '/admin/reviews', label: tx('Reviews') },
          { to: '/admin/users', label: tx('Users') },
          { to: '/admin/logs', label: tx('Query Log') },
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
    { label: tx('Movies'), value: s.movies, to: '/admin/titles' },
    { label: tx('Series'), value: s.series, to: '/admin/titles' },
    { label: tx('Episodes'), value: s.episodes, to: '/admin/titles' },
    { label: tx('Genres'), value: s.genres, to: '/admin/genres' },
    { label: tx('Platforms'), value: s.platforms, to: '/admin/platforms' },
    { label: tx('Reviews'), value: s.reviews, to: '/admin/reviews' },
    { label: tx('Users'), value: s.users, to: '/admin/users' },
    { label: tx('Watchlist entries'), value: s.watchlistEntries },
    { label: tx('Watched episodes'), value: s.watchedEpisodes },
    { label: tx('Logged SQL queries'), value: s.loggedQueries, to: '/admin/logs' },
  ]
  return (
    <div className="subpage">
      <div className="stat-grid">
        {cards.map((c) => {
          const body = <><b>{Number(c.value).toLocaleString(locale)}</b><span>{c.label}</span></>
          return c.to
            ? <Link key={c.label} to={c.to} className="stat-card">{body}</Link>
            : <div key={c.label} className="stat-card">{body}</div>
        })}
      </div>
      <p className="muted" style={{ marginTop: 18 }}>
        {tx('Last SQL query logged: {0}', s.lastQueryAt ? fmtDateTime(s.lastQueryAt) : '—')}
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

export function AdminUsers() {
  return <UsersTab />
}

export function AdminLogs() {
  return <QueryLogTab />
}
