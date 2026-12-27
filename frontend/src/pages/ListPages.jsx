import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useOutletContext, useParams, useSearchParams } from 'react-router-dom'
import { api, qs } from '../api.js'
import { useAuth } from '../auth.jsx'
import { HeartIcon, PlusIcon } from '../components/icons.jsx'
import { ListCard, MemberLists } from '../components/Lists.jsx'
import { TitlePicker } from '../components/Profile.jsx'
import { Avatar, BackLink, Empty, ErrorBox, Loading, Poster, SectionTitle, Tabs, userPath } from '../components/ui.jsx'
import { usePageTitle } from '../hooks.js'
import { goBack } from '../trail.js'
import { LoginFirst } from './SocialPages.jsx'
import { tx } from '../i18n.js'

/* ================= /lists ================= */

export function ListsPage() {
  usePageTitle(tx('Lists'))
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') || 'popular'
  const page = Math.max(Number(params.get('page')) || 1, 1)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const mine = tab === 'mine' && user
  const none = !mine && page === 1 && data?.items.length === 0
  const newUrl = user ? '/lists/new' : '/login?next=/lists/new'

  const load = useCallback(async () => {
    setData(null)
    try {
      setData(await api(`/lists${qs({ sort: tab, page })}`))
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }, [tab, page])

  useEffect(() => { if (!mine) load() }, [load, mine])

  const tabs = [{ key: 'popular', label: tx('Popular') }, { key: 'new', label: tx('Newest') }]
  if (user) tabs.push({ key: 'mine', label: tx('Your lists') })
  return (
    <div className="page">
      <div className="title-row">
        <h1>{tx('Lists')}</h1>
        {!none && <Link className="btn btn-primary btn-sm" to={newUrl}><PlusIcon />{' '}{tx('New list')}</Link>}
      </div>
      <Tabs tabs={tabs} active={mine ? 'mine' : tab} onChange={(t) => setParams({ tab: t })} />
      <div className="tab-body">
        {mine ? <MemberLists username={user.username} own /> : (
          <>
            <ErrorBox message={error} onRetry={load} />
            {!data && !error && <Loading />}
            {none && (
              <div className="first-one">
                <h2>{tx('No lists yet')}</h2>
                <p>{tx('Collect titles around an idea, such as films for a rainy day, and share them.')}</p>
                <Link className="btn btn-primary btn-sm" to={newUrl}><PlusIcon />{' '}{tx('New list')}</Link>
              </div>
            )}
            <div className="list-grid">{data?.items.map((l) => <ListCard key={l.listId} list={l} />)}</div>
            {data && (page > 1 || data.hasMore) && (
              <div className="pager">
                <button className="btn btn-ghost" disabled={page <= 1} onClick={() => setParams({ tab, page: page - 1 })}>{tx('← Previous')}</button>
                <button className="btn btn-ghost" disabled={!data.hasMore} onClick={() => setParams({ tab, page: page + 1 })}>{tx('Next →')}</button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}

/* ================= /profile/lists ================= */

export function ProfileLists() {
  const { data } = useOutletContext()
  return (
    <div className="subpage wide">
      <SectionTitle title={tx('Your lists')} />
      <p><Link className="btn btn-primary" to="/lists/new"><PlusIcon />{' '}{tx('New list')}</Link></p>
      <MemberLists username={data.profile.username} own />
    </div>
  )
}

/* ================= /lists/:id ================= */

function useList(id) {
  const { user } = useAuth()
  const [list, setList] = useState(null)
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    try {
      setList(await api(`/lists/${id}`))
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }, [id])
  useEffect(() => { load() }, [load, user])
  return { list, error, load }
}

export function ListPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const { list, error, load } = useList(id)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  usePageTitle(list?.name)

  async function act(work) {
    setBusy(true)
    setActionError('')
    try {
      await work()
    } catch (err) {
      setActionError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const like = () => act(async () => {
    await api(`/lists/${id}/like`, { method: list.likedByMe ? 'DELETE' : 'POST' })
    await load()
  })

  function remove() {
    if (!window.confirm(tx('Delete the list "{0}"?', list.name))) return
    act(async () => {
      await api(`/lists/${id}`, { method: 'DELETE' })
      goBack(navigate, '/lists')
    })
  }

  if (error) return <div className="page"><BackLink to="/lists" /><ErrorBox message={error} /></div>
  if (!list) return <div className="page"><Loading /></div>
  const seen = list.items.filter((t) => t.seen).length
  return (
    <div className="page">
      <BackLink to="/lists" />
      <Link to={userPath(list.username)} className="person list-by"><Avatar name={list.username} version={list.avatarVersion} small />{' '}{tx('List by')}{' '}<b>{list.username}</b></Link>
      <h1>{list.name}</h1>
      {list.description && <p className="list-text">{list.description}</p>}
      <div className="list-actions">
        {user ? (
          <button className={`btn btn-ghost ${list.likedByMe ? 'liked' : ''}`} aria-pressed={list.likedByMe} disabled={busy} onClick={like}>
            <HeartIcon filled={list.likedByMe} /> {list.likeCount} <span className="sr-only">{tx('likes')}</span>
          </button>
        ) : <span className="muted">{tx('{0} like{1}', list.likeCount, list.likeCount === 1 ? '' : 's')}</span>}
        {list.mine && <Link className="btn btn-ghost" to={`/lists/${id}/edit`} state={{ fromList: true }}>{tx('Edit list')}</Link>}
        {(list.mine || user?.role === 'admin') && <button className="btn btn-danger" disabled={busy} onClick={remove}>{tx('Delete')}</button>}
        {!list.isPublic && <span className="muted">{tx('Private: only you can see it')}</span>}
      </div>
      <ErrorBox message={actionError} />
      {user && list.items.length > 0 && (
        <div className="progress list-progress">
          <div className="progress-track"><div className="progress-fill" style={{ width: `${(seen / list.items.length) * 100}%` }} /></div>
          <span className="progress-label">{tx('You have watched {0} of {1}', seen, list.items.length)}</span>
        </div>
      )}
      {list.items.length === 0 && <Empty>{tx('This list is empty.')}{list.mine && <> <Link to={`/lists/${id}/edit`} state={{ fromList: true }}>{tx('Add titles')}</Link></>}</Empty>}
      <div className="film-wall">
        {list.items.map((t, i) => (
          <Link key={t.id} to={`/title/${t.id}`} className={`mini-poster ${t.seen ? 'seen' : ''}`} title={`${t.title}${t.year ? ` (${t.year})` : ''}`}>
            <div className="poster-frame"><Poster url={t.posterUrl} title={t.title} /></div>
            {t.seen && <i className="seen-mark" title={tx('Watched')}>✓</i>}
            {list.isRanked && <span className="rank">{i + 1}</span>}
          </Link>
        ))}
      </div>
    </div>
  )
}

/* ================= /lists/new, /lists/:id/edit ================= */

function DetailsForm({ list, button, onSave }) {
  const [form, setForm] = useState({
    name: list?.name || '', description: list?.description || '', isPublic: list?.isPublic ?? true, isRanked: list?.isRanked ?? false,
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await onSave(form)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  const check = (key, label, hint) => (
    <label className="check">
      <input type="checkbox" checked={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.checked })} />
      <span>{label}<small className="muted">{hint}</small></span>
    </label>
  )
  return (
    <form className="panel" onSubmit={submit}>
      <div className="field">
        <label htmlFor="list-name">{tx('Name')}</label>
        <input id="list-name" required maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      </div>
      <div className="field">
        <label htmlFor="list-text">{tx('Description (optional)')}</label>
        <textarea id="list-text" rows={3} maxLength={1000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
      </div>
      {check('isPublic', tx('Public'), tx('Everyone can see and like it'))}
      {check('isRanked', tx('Ranked'), tx('Shows the numbers 1, 2, 3 …'))}
      <ErrorBox message={error} />
      <button className="btn btn-primary" disabled={busy || !form.name.trim()}>{busy ? tx('Please wait…') : button}</button>
    </form>
  )
}

export function NewListPage() {
  usePageTitle(tx('New list'))
  const { user } = useAuth()
  const navigate = useNavigate()
  if (!user) return <LoginFirst />
  return (
    <div className="page narrow">
      <BackLink to="/lists" />
      <h1>{tx('New list')}</h1>
      <DetailsForm button={tx('Create and add titles')} onSave={async (form) => {
        const { listId } = await api('/lists', { method: 'POST', body: form })
        navigate(`/lists/${listId}/edit`, { replace: true })
      }} />
    </div>
  )
}

export function EditListPage() {
  const { id } = useParams()
  const location = useLocation()
  const { user } = useAuth()
  const navigate = useNavigate()
  const { list, error, load } = useList(id)
  const [picking, setPicking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  usePageTitle(tx('Edit list'))

  if (!user) return <LoginFirst />
  if (error || (list && !list.mine)) {
    return <div className="page"><BackLink to="/lists" /><ErrorBox message={error || tx('You can only change your own lists.')} /></div>
  }
  if (!list) return <div className="page"><Loading /></div>

  async function run(work) {
    setBusy(true)
    setActionError('')
    try {
      await work()
      await load()
    } catch (err) {
      setActionError(err.message)
    } finally {
      setBusy(false)
    }
  }

  function move(from, to) {
    const ids = list.items.map((t) => t.id)
    ids.splice(to, 0, ids.splice(from, 1)[0])
    run(() => api(`/lists/${id}/order`, { method: 'PUT', body: { ids } }))
  }

  return (
    <div className="page narrow">
      <BackLink to={`/lists/${id}`} />
      <h1>{tx('Edit list')}</h1>
      <SectionTitle title={tx('Titles ({0})', list.items.length)} />
      <p><button className="btn btn-primary" disabled={busy} onClick={() => setPicking(true)}><PlusIcon />{' '}{tx('Add a title')}</button></p>
      <ErrorBox message={actionError} />
      <ol className="people edit-items">
        {list.items.map((t, i) => (
          <li key={t.id}>
            <span className="last-watched"><Poster url={t.posterUrl} title={t.title} />
              <span className="person-text"><b className="one-line">{list.isRanked && `${i + 1}. `}{t.title}</b><small className="muted">{t.year}</small></span></span>
            <span className="edit-buttons">
              <button className="btn btn-ghost btn-sm" disabled={busy || i === 0} aria-label={tx('Move {0} up', t.title)} onClick={() => move(i, i - 1)}>↑</button>
              <button className="btn btn-ghost btn-sm" disabled={busy || i === list.items.length - 1} aria-label={tx('Move {0} down', t.title)} onClick={() => move(i, i + 1)}>↓</button>
              <button className="btn btn-ghost btn-sm" disabled={busy} aria-label={tx('Remove {0}', t.title)}
                onClick={() => run(() => api(`/lists/${id}/items/${t.id}`, { method: 'DELETE' }))}>✕</button>
            </span>
          </li>
        ))}
      </ol>
      <SectionTitle title={tx('Details')} />
      <DetailsForm list={list} button={tx('Save')} onSave={async (form) => {
        await api(`/lists/${id}`, { method: 'PUT', body: form })
        // back to the list when it was open before, otherwise open it in place of this form
        if (location.state?.fromList) navigate(-1)
        else navigate(`/lists/${id}`, { replace: true })
      }} />
      {picking && (
        <TitlePicker heading={tx('Add a title')} onClose={() => setPicking(false)} onPick={(t) => {
          setPicking(false)
          run(() => api(`/lists/${id}/items`, { method: 'POST', body: { contentId: t.id } }))
        }} />
      )}
    </div>
  )
}
