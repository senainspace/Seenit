import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { api, fmtRecent, qs } from '../api.js'
import { useAuth } from '../auth.jsx'
import { MessageIcon, PlusIcon } from '../components/icons.jsx'
import { TitlePicker } from '../components/Profile.jsx'
import { Avatar, BackLink, Empty, ErrorBox, Loading, Poster, SectionTitle, userPath } from '../components/ui.jsx'
import { usePageTitle } from '../hooks.js'
import { goBack } from '../trail.js'
import { LoginFirst } from './SocialPages.jsx'
import { plural, tx } from '../i18n.js'

const loginUrl = (path) => `/login?next=${encodeURIComponent(path)}`

/* ================= /communities ================= */

function CommunityCard({ c }) {
  return (
    <Link to={`/communities/${c.communityId}`} className="community-card">
      <b>{c.name}</b>
      {c.description && <p>{c.description}</p>}
      <small className="muted">{plural(c.memberCount, 'member')} · {plural(c.postCount, 'post')}{c.joined && <span className="joined">{' '}{tx('· Joined')}</span>}</small>
    </Link>
  )
}

export function CommunitiesPage() {
  usePageTitle(tx('Communities'))
  const { user } = useAuth()
  const [q, setQ] = useState('')
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    const timer = setTimeout(() => {
      api(`/communities${qs({ q: q.trim() })}`)
        .then((d) => { if (!cancelled) { setItems(d); setError('') } })
        .catch((err) => !cancelled && setError(err.message))
    }, q ? 250 : 0)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [q, user])

  const group = (title, list) => list.length > 0 && (
    <>
      <SectionTitle title={title} />
      <div className="community-grid">{list.map((c) => <CommunityCard key={c.communityId} c={c} />)}</div>
    </>
  )
  const mine = items?.filter((c) => c.joined) || []
  const none = items?.length === 0 && !q.trim()
  const newUrl = user ? '/communities/new' : loginUrl('/communities/new')
  return (
    <div className="page">
      <BackLink to="/friends" className="back-link phone-only" />
      <div className="title-row">
        <h1>{tx('Communities')}</h1>
        {!none && <Link className="btn btn-primary btn-sm" to={newUrl}><PlusIcon />{' '}{tx('New community')}</Link>}
      </div>
      {!none && <input type="search" className="wide-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx('Find a community')} aria-label={tx('Find a community')} />}
      <ErrorBox message={error} />
      {!items && !error && <Loading />}
      {none && (
        <div className="first-one">
          <h2>{tx('No communities yet')}</h2>
          <p>{tx('Start one for a genre, a director or a series, and talk about it with other members.')}</p>
          <Link className="btn btn-primary btn-sm" to={newUrl}><PlusIcon />{' '}{tx('New community')}</Link>
        </div>
      )}
      {items?.length === 0 && q.trim() && <Empty>{tx('No communities found.')}</Empty>}
      {group(tx('Your communities'), mine)}
      {group(mine.length > 0 ? tx('Discover') : tx('All communities'), items?.filter((c) => !c.joined) || [])}
    </div>
  )
}

/* ================= /communities/new ================= */

function CommunityForm({ community, button, onSave, onCancel }) {
  const [name, setName] = useState(community?.name || '')
  const [description, setDescription] = useState(community?.description || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await onSave({ name, description })
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <form className="panel" onSubmit={submit}>
      <div className="field">
        <label htmlFor="community-name">{tx('Name')}</label>
        <input id="community-name" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="community-text">{tx('What is it about? (optional)')}</label>
        <textarea id="community-text" rows={3} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>
      <ErrorBox message={error} />
      <div className="form-actions">
        <button className="btn btn-primary" disabled={busy || !name.trim()}>{busy ? tx('Please wait…') : button}</button>
        {onCancel && <button type="button" className="btn btn-ghost" onClick={onCancel}>{tx('Cancel')}</button>}
      </div>
    </form>
  )
}

export function NewCommunityPage() {
  usePageTitle(tx('New community'))
  const { user } = useAuth()
  const navigate = useNavigate()
  if (!user) return <LoginFirst />
  return (
    <div className="page narrow">
      <BackLink to="/communities" />
      <h1>{tx('New community')}</h1>
      <p className="muted">{tx('Everyone can read a community. Members can post and reply.')}</p>
      <CommunityForm button={tx('Create')} onSave={async (body) => {
        const { communityId } = await api('/communities', { method: 'POST', body })
        navigate(`/communities/${communityId}`, { replace: true })
      }} />
    </div>
  )
}

/* ================= /communities/:id ================= */

// writes a post, or a reply when parentId is given
function PostForm({ communityId, parentId, onPosted }) {
  const [text, setText] = useState('')
  const [film, setFilm] = useState(null)
  const [picking, setPicking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const post = await api(`/communities/${communityId}/posts`, { method: 'POST', body: { text, parentId, contentId: film?.id } })
      setText('')
      setFilm(null)
      onPosted(post)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (parentId) {
    return (
      <form className="inline-form" onSubmit={submit}>
        <input value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} placeholder={tx('Write a reply')} aria-label={tx('Write a reply')} />
        <button className="btn btn-primary" disabled={busy || !text.trim()}>{tx('Reply')}</button>
        <ErrorBox message={error} />
      </form>
    )
  }
  return (
    <form className="panel post-form" onSubmit={submit}>
      <textarea rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder={tx('Share something with the community')} aria-label={tx('New post')} />
      {film && (
        <div className="shared-title">
          <Poster url={film.posterUrl} title={film.title} /><b>{film.title}</b>
          <button type="button" className="link-button" onClick={() => setFilm(null)}>{tx('Remove')}</button>
        </div>
      )}
      <ErrorBox message={error} />
      <div className="post-form-actions">
        {!film && <button type="button" className="btn btn-ghost" onClick={() => setPicking(true)}><PlusIcon />{' '}{tx('Title')}</button>}
        <button className="btn btn-primary" disabled={busy || !text.trim()}>{busy ? tx('Posting…') : tx('Post')}</button>
      </div>
      {picking && <TitlePicker heading={tx('Which title is it about?')} onClose={() => setPicking(false)} onPick={(t) => { setFilm(t); setPicking(false) }} />}
    </form>
  )
}

function Post({ post, community, onDeleted, isReply = false }) {
  const { user } = useAuth()
  const [replies, setReplies] = useState(null)
  const [open, setOpen] = useState(false)
  const [count, setCount] = useState(post.replyCount)
  const [error, setError] = useState('')
  const canDelete = user && (user.userId === post.userId || community.canManage)

  async function toggle() {
    setOpen(!open)
    if (open) return
    try {
      const items = await api(`/communities/posts/${post.postId}/replies`)
      setReplies(items)
      setCount(items.length)
    } catch (err) {
      setError(err.message)
    }
  }

  async function remove() {
    if (!window.confirm(isReply ? tx('Delete this reply?') : tx('Delete this post and its replies?'))) return
    try {
      await api(`/communities/posts/${post.postId}`, { method: 'DELETE' })
      onDeleted(post.postId)
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <article className={isReply ? 'reply' : 'post'}>
      <Avatar name={post.username} version={post.avatarVersion} small={isReply} />
      <div className="post-body">
        <Link className="review-user" to={userPath(post.username)}>{post.username}</Link>
        <span className="review-date">{fmtRecent(post.createdAt)}</span>
        <p>{post.body}</p>
        {post.contentId && (
          <Link to={`/title/${post.contentId}`} className="shared-title">
            <Poster url={post.posterUrl} title={post.title} />
            <span className="person-text"><b>{post.title}</b><small className="muted">{post.year}</small></span>
          </Link>
        )}
        <ErrorBox message={error} />
        <div className="review-tools">
          {!isReply && <button aria-expanded={open} onClick={toggle}><MessageIcon size={18} /> {count > 0 ? plural(count, 'reply', 'replies') : tx('Reply')}</button>}
          {canDelete && <button className="danger" onClick={remove}>{tx('Delete')}</button>}
        </div>
        {open && (
          <div className="replies">
            {!replies && !error && <Loading />}
            {replies?.map((r) => (
              <Post key={r.postId} post={r} community={community} isReply
                onDeleted={(id) => { setReplies(replies.filter((x) => x.postId !== id)); setCount(count - 1) }} />
            ))}
            {community.joined
              ? replies && <PostForm communityId={community.communityId} parentId={post.postId} onPosted={(r) => { setReplies([...replies, r]); setCount(count + 1) }} />
              : <p className="muted">{tx('Join the community to reply.')}</p>}
          </div>
        )}
      </div>
    </article>
  )
}

export function CommunityPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [community, setCommunity] = useState(null)
  const [posts, setPosts] = useState({ items: [], hasMore: false })
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  usePageTitle(community?.name)

  const load = useCallback(async () => {
    try {
      const [c, p] = await Promise.all([api(`/communities/${id}`), api(`/communities/${id}/posts`)])
      setCommunity(c)
      setPosts(p)
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }, [id])

  useEffect(() => { load() }, [load, user])

  async function act(work) {
    setBusy(true)
    setError('')
    try {
      await work()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const membership = () => act(async () => {
    await api(`/communities/${id}/membership`, { method: community.joined ? 'DELETE' : 'POST' })
    await load()
  })

  const more = () => act(async () => {
    const d = await api(`/communities/${id}/posts${qs({ before: posts.items.at(-1).postId })}`)
    setPosts({ items: [...posts.items, ...d.items], hasMore: d.hasMore })
  })

  function remove() {
    if (!window.confirm(tx('Delete "{0}" with all its posts? This cannot be undone.', community.name))) return
    act(async () => {
      await api(`/communities/${id}`, { method: 'DELETE' })
      goBack(navigate, '/communities')
    })
  }

  if (!community) return <div className="page"><BackLink to="/communities" />{error ? <ErrorBox message={error} /> : <Loading />}</div>
  return (
    <div className="page">
      <BackLink to="/communities" />
      <div className="title-row">
        <h1>{community.name}</h1>
        {!user && <Link className="btn btn-primary" to={loginUrl(pathname)}>{tx('Log in to join')}</Link>}
        {user && !community.isOwner && (
          <button className={`btn ${community.joined ? 'btn-ghost' : 'btn-primary'}`} disabled={busy} onClick={membership}>{community.joined ? tx('Leave') : tx('Join')}</button>
        )}
      </div>
      {community.description && <p className="list-text">{community.description}</p>}
      <div className="community-people">
        <span className="avatar-row">
          {community.members.slice(0, 8).map((m) => <Link key={m.username} to={userPath(m.username)} title={m.username}><Avatar name={m.username} version={m.avatarVersion} small /></Link>)}
        </span>
        <span className="muted">{plural(community.memberCount, 'member')}{community.owner && <>{' '}{tx('· Started by')}{' '}<Link to={userPath(community.owner)}>{community.owner}</Link></>}</span>
        {community.canManage && !editing && (
          <>
            <button className="link-button" onClick={() => setEditing(true)}>{tx('Edit')}</button>
            <button className="link-button danger" disabled={busy} onClick={remove}>{tx('Delete')}</button>
          </>
        )}
      </div>
      <ErrorBox message={error} />
      <div className="subpage">
        {editing && (
          <CommunityForm community={community} button={tx('Save')} onCancel={() => setEditing(false)} onSave={async (body) => {
            await api(`/communities/${id}`, { method: 'PUT', body })
            setEditing(false)
            await load()
          }} />
        )}
        {community.joined && <PostForm communityId={id} onPosted={(p) => setPosts({ ...posts, items: [p, ...posts.items] })} />}
        {posts.items.length === 0 && <Empty>{tx('No posts yet.{0}', community.joined ? tx(' Write the first one!') : tx(' Join to write the first one.'))}</Empty>}
        <div className="posts">
          {posts.items.map((p) => (
            <Post key={p.postId} post={p} community={community} onDeleted={(postId) => setPosts({ ...posts, items: posts.items.filter((x) => x.postId !== postId) })} />
          ))}
        </div>
        {posts.hasMore && <button className="btn btn-ghost more" disabled={busy} onClick={more}>{tx('Show older posts')}</button>}
      </div>
    </div>
  )
}
