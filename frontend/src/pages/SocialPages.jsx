import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { api, fmtCinemaDay, fmtRecent, qs, seenLine } from '../api.js'
import { useAuth } from '../auth.jsx'
import { myCountry } from '../country.js'
import { chatDay } from '../diary.js'
import { PlusIcon, SendIcon } from '../components/icons.jsx'
import { ProfileHeader, ProfileShowcase, TitlePicker } from '../components/Profile.jsx'
import { MemberLists } from '../components/Lists.jsx'
import ReviewCard from '../components/ReviewCard.jsx'
import { Avatar, BackLink, Empty, ErrorBox, Loading, Poster, SectionTitle, StaticStars, SubNav, userPath } from '../components/ui.jsx'
import { usePageTitle, usePolling } from '../hooks.js'
import { useNotifications } from '../notifications.jsx'
import { locale, plural, tx } from '../i18n.js'

const chatPath = (username) => `/messages/${encodeURIComponent(username)}`

export function LoginFirst() {
  const { pathname } = useLocation()
  return <Navigate to={`/login?next=${encodeURIComponent(pathname)}`} replace />
}

/* ================= friend buttons ================= */

function RelationButtons({ username, relation, onChange }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { refresh } = useNotifications()

  async function act(method, kind, question) {
    if (question && !window.confirm(question)) return
    setBusy(true)
    setError('')
    try {
      await api(`/${kind}/${encodeURIComponent(username)}`, { method })
      refresh()
      await onChange()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const button = (label, style, ...args) => (
    <button className={`btn btn-sm ${style}`} disabled={busy} onClick={() => act(...args)}>{label}</button>
  )
  return (
    <div className="relation">
      {relation === 'none' && button(tx('Add friend'), 'btn-primary', 'POST', 'friends')}
      {relation === 'outgoing' && button(tx('Cancel request'), 'btn-ghost', 'DELETE', 'friends')}
      {relation === 'incoming' && button(tx('Accept'), 'btn-primary', 'POST', 'friends')}
      {relation === 'incoming' && button(tx('Decline'), 'btn-ghost', 'DELETE', 'friends')}
      {relation === 'friends' && <Link className="btn btn-sm btn-primary" to={chatPath(username)}>{tx('Message')}</Link>}
      {relation === 'friends' && button(tx('Unfriend'), 'btn-ghost', 'DELETE', 'friends', tx('Remove {0} from your friends?', username))}
      {relation === 'blocked'
        ? button(tx('Unblock'), 'btn-ghost', 'DELETE', 'blocks')
        : button(tx('Block'), 'btn-danger', 'POST', 'blocks', tx('Block {0}? You will not be able to contact each other.', username))}
      {error && <span className="field-error" role="alert">{error}</span>}
    </div>
  )
}

function PersonList({ people, onChange }) {
  return (
    <ul className="people">
      {people.map((p) => (
        <li key={p.username}>
          <Link to={userPath(p.username)} className="person"><Avatar name={p.username} version={p.avatarVersion} /> <b>{p.username}</b></Link>
          <RelationButtons username={p.username} relation={p.relation} onChange={onChange} />
        </li>
      ))}
    </ul>
  )
}


// my friends with what they watched last; unfriend and block are on their profile
function FriendCards({ friends }) {
  return (
    <ul className="people">
      {friends.map((f) => (
        <li key={f.username}>
          <Link to={userPath(f.username)} className="person">
            <Avatar name={f.username} version={f.avatarVersion} online={f.online} />
            <span className="person-text">
              <b>{f.username}</b>
              {seenLine(f) && <small className={f.online ? 'online' : 'muted'}>{seenLine(f)}</small>}
              <small className="muted">{f.reviewCount > 0 ? plural(f.reviewCount, 'title') : tx('Nothing logged yet')}{f.inCommon > 0 && tx(' · {0} in common', f.inCommon)}</small>
            </span>
          </Link>
          {f.lastId && (
            <Link to={`/title/${f.lastId}`} className="last-watched">
              <Poster url={f.lastPoster} title={f.lastTitle} />
              <span className="person-text">
                <small className="muted">{tx('Last watched')}</small>
                <span className="one-line">{f.lastTitle}</span>
                <StaticStars value={f.lastRating} />
              </span>
            </Link>
          )}
          <Link className="btn btn-sm btn-ghost" to={chatPath(f.username)}>{tx('Message')}</Link>
        </li>
      ))}
    </ul>
  )
}

function PopularWithFriends({ items }) {
  return (
    <>
      <SectionTitle title={tx('Popular with friends')} />
      <div className="poster-row">
        {items.map((t) => (
          <Link key={t.id} to={`/title/${t.id}`} className="poster-card compact">
            <div className="poster-frame"><Poster url={t.posterUrl} title={t.title} /></div>
            <span className="poster-name" title={t.title}>{t.title}</span>
            <StaticStars value={Math.round(t.average * 4) / 4} />
            <div className="poster-meta one-line" title={t.friends.join(', ')}>
              {t.friends[0]}{t.friends.length > 1 && tx(' and {0} more', t.friends.length - 1)}
            </div>
          </Link>
        ))}
      </div>
    </>
  )
}

function Suggestions({ people, onChange }) {
  return (
    <>
      <SectionTitle title={tx('People you may know')} />
      <ul className="people">
        {people.map((p) => (
          <li key={p.username}>
            <Link to={userPath(p.username)} className="person">
              <Avatar name={p.username} version={p.avatarVersion} />
              <span className="person-text">
                <b>{p.username}</b>
                <small className="muted">
                  {p.mutualFriends > 0 ? plural(p.mutualFriends, 'mutual friend') : tx('You both love {0}', plural(p.sameFavorites, 'title'))}
                </small>
              </span>
            </Link>
            <AddFriend username={p.username} onChange={onChange} />
          </li>
        ))}
      </ul>
    </>
  )
}

function AddFriend({ username, onChange }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function add() {
    setBusy(true)
    try {
      await api(`/friends/${encodeURIComponent(username)}`, { method: 'POST' })
      await onChange()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }
  return error
    ? <span className="field-error" role="alert">{error}</span>
    : <button className="btn btn-sm btn-primary" disabled={busy} onClick={add}>{tx('Add friend')}</button>
}

/* ================= /friends ================= */

const FRIEND_TABS = (requests) => [
  { to: '/friends', label: tx('Friends'), end: true, count: requests || undefined },
  { to: '/friends/feed', label: tx('Activity') },
  { to: '/communities', label: tx('Communities'), phoneOnly: true },
]

export function FriendsPage() {
  usePageTitle(tx('Friends'))
  const { user } = useAuth()
  const { friendRequests } = useNotifications()
  const [data, setData] = useState(null)
  const [more, setMore] = useState({ popular: [], suggestions: [] })
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [found, setFound] = useState(null)

  const load = useCallback(async () => {
    try {
      setData(await api('/friends'))
      setError('')
    } catch (err) {
      setError(err.message)
    }
    api('/friends/discover').then(setMore).catch(() => {}) // extras: the page works without them
  }, [])

  const search = useCallback(async () => {
    if (q.trim().length < 2) return setFound(null)
    try {
      setFound(await api(`/users${qs({ q: q.trim() })}`))
    } catch (err) {
      setError(err.message)
    }
  }, [q])

  useEffect(() => {
    if (user) load()
  }, [user, load])

  if (!user) return <LoginFirst />
  const changed = async () => {
    await load()
    if (found) await search()
  }

  return (
    <div className="page">
      <h1>{tx('Friends')}</h1>
      <SubNav items={FRIEND_TABS(friendRequests)} label={tx('Friends sections')} />
      <div className="subpage">
        <form className="inline-form" role="search" onSubmit={(e) => { e.preventDefault(); search() }}>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx('Find people by username')} aria-label={tx('Find people by username')} />
          <button className="btn btn-primary" disabled={q.trim().length < 2}>{tx('Search')}</button>
        </form>
        <ErrorBox message={error} onRetry={load} />
        {found && (
          <>
            <SectionTitle title={tx('Search results')} />
            {found.length === 0 ? <Empty>{tx('No members found.')}</Empty> : <PersonList people={found} onChange={changed} />}
          </>
        )}
        {!data && !error && <Loading />}
        {data && (
          <>
            {data.incoming.length > 0 && <><SectionTitle title={tx('Friend requests')} /><PersonList people={data.incoming} onChange={changed} /></>}
            <SectionTitle title={tx('Your friends ({0})', data.friends.length)} />
            {data.friends.length === 0
              ? <Empty>{tx('No friends yet. Search for a username above to send a request.')}</Empty>
              : <FriendCards friends={data.friends} />}
            {more.popular.length > 0 && <PopularWithFriends items={more.popular} />}
            {more.suggestions.length > 0 && <Suggestions people={more.suggestions} onChange={changed} />}
            {data.outgoing.length > 0 && <><SectionTitle title={tx('Sent requests')} /><PersonList people={data.outgoing} onChange={changed} /></>}
            {data.blocked.length > 0 && <><SectionTitle title={tx('Blocked')} /><PersonList people={data.blocked} onChange={changed} /></>}
          </>
        )}
      </div>
    </div>
  )
}

export function FeedPage() {
  usePageTitle(tx('Friends’ activity'))
  const { user } = useAuth()
  const { friendRequests } = useNotifications()
  const [params, setParams] = useSearchParams()
  const page = Math.max(Number(params.get('page')) || 1, 1)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      setData(await api(`/feed?page=${page}`))
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }, [page])

  useEffect(() => {
    if (user) load()
  }, [user, load])

  if (!user) return <LoginFirst />
  return (
    <div className="page">
      <h1>{tx('Friends')}</h1>
      <SubNav items={FRIEND_TABS(friendRequests)} label={tx('Friends sections')} />
      <div className="subpage review-list">
        <ErrorBox message={error} onRetry={load} />
        {!data && !error && <Loading />}
        {data?.items.length === 0 && <Empty>{tx('Reviews by your friends will appear here.')}</Empty>}
        {data?.items.map((r) => <ReviewCard key={r.reviewId} r={r} showTitle />)}
        {data && (page > 1 || data.hasMore) && (
          <div className="pager">
            <button className="btn btn-ghost" disabled={page <= 1} onClick={() => setParams({ page: page - 1 })}>{tx('← Newer')}</button>
            <button className="btn btn-ghost" disabled={!data.hasMore} onClick={() => setParams({ page: page + 1 })}>{tx('Older →')}</button>
          </div>
        )}
      </div>
    </div>
  )
}

/* ================= /u/:username ================= */

export function UserPage() {
  const { username } = useParams()
  usePageTitle(username)
  const { user } = useAuth()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      setData(await api(`/users/${encodeURIComponent(username)}`))
      setError('')
    } catch (err) {
      setData(null)
      setError(err.message)
    }
  }, [username])

  useEffect(() => { load() }, [load, user])

  if (error) return <div className="page"><BackLink to="/" /><ErrorBox message={error} /></div>
  if (!data) return <div className="page"><Loading /></div>
  return (
    <div className="page">
      <BackLink to="/friends" />
      <ProfileHeader profile={data}>
        {data.relation === 'self' && <Link className="btn btn-ghost" to="/profile">{tx('Open my profile')}</Link>}
        {user && data.relation !== 'self' && <RelationButtons username={data.username} relation={data.relation} onChange={load} />}
        {!user && <Link className="btn btn-primary" to={`/login?next=${encodeURIComponent(userPath(data.username))}`}>{tx('Log in to add as friend')}</Link>}
      </ProfileHeader>
      <ProfileShowcase profile={data} onChange={load} />
      <SectionTitle title={tx('Lists')} />
      <MemberLists key={data.username} username={data.username} />
    </div>
  )
}

/* ================= /messages ================= */

// "/messages?title=5" comes from a title page: choose who gets it
export function MessagesPage() {
  usePageTitle(tx('Messages'))
  const { user } = useAuth()
  const [params] = useSearchParams()
  const titleId = params.get('title')
  const [sharing, setSharing] = useState(null)
  const [friends, setFriends] = useState([])
  const [ideas, setIdeas] = useState([])
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')
  const load = useCallback(() => {
    api('/messages').then((d) => { setItems(d); setError('') }).catch((err) => setError(err.message))
  }, [])
  usePolling(load, 15000, !!user)

  useEffect(() => {
    if (!user) return
    api('/friends').then((d) => setFriends(d.friends)).catch(() => {})
    api(`/content/in-cinemas${qs({ region: myCountry })}`).then((d) => setIdeas(d.slice(0, 12))).catch(() => {})
  }, [user])
  useEffect(() => {
    if (titleId) api(`/content/${encodeURIComponent(titleId)}`).then(setSharing).catch((err) => setError(err.message))
  }, [titleId])
  const withTitle = titleId && sharing ? `?title=${sharing.id}` : ''
  const watched = friends.filter((f) => f.lastId).sort((a, b) => b.lastDay.localeCompare(a.lastDay)).slice(0, 4)

  if (!user) return <LoginFirst />
  return (
    <div className="page">
      <h1>{tx('Messages')}</h1>
      <div className="subpage">
        <ErrorBox message={error} onRetry={load} />
        {withTitle && (
          <div className="share-banner">
            <Poster url={sharing.posterUrl} title={sharing.title} />
            <span className="person-text"><small className="muted">{tx('Choose a friend to send')}</small><b>{sharing.title}</b></span>
            <Link className="btn btn-sm btn-ghost" to={`/title/${sharing.id}`}>{tx('Cancel')}</Link>
          </div>
        )}
        {friends.length > 0 && (
          <nav className="friend-strip" aria-label={tx('Start a chat')}>
            {friends.map((f) => (
              <Link key={f.username} to={chatPath(f.username) + withTitle} aria-label={`${f.username}${f.online ? ', online' : ''}`}>
                <Avatar name={f.username} version={f.avatarVersion} online={f.online} />
                <span className="one-line">{f.username}</span>
              </Link>
            ))}
          </nav>
        )}
        {!items && !error && <Loading />}
        {items?.length === 0 && friends.length > 0 && <Empty>{tx('No messages yet. Pick a friend above to start a chat.')}</Empty>}
        {items?.length === 0 && friends.length === 0 && (
          <Empty>{tx('No messages yet. You can message people who are your friends.')}<Link className="btn btn-primary btn-sm" to="/friends">{tx('Open friends')}</Link></Empty>
        )}
        <ul className="people">
          {items?.map((c) => (
            <li key={c.username}>
              <Link to={chatPath(c.username) + withTitle} className="person conversation">
                <Avatar name={c.username} version={c.avatarVersion} online={c.online} />
                <span className="conversation-text">
                  <b>{c.username}</b>
                  <span className={c.unread ? 'unread' : 'muted'}>{c.mine ? tx('You: ') : ''}{c.body}</span>
                </span>
                <span className="conversation-side">
                  <small className="muted">{fmtRecent(c.createdAt)}</small>
                  {c.unread > 0 && <span className="count" aria-label={tx('{0} unread', c.unread)}>{c.unread}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {!withTitle && watched.length > 0 && (
          <>
            <SectionTitle title={tx('Talk about what they watched')} />
            <ul className="people">
              {watched.map((f) => (
                <li key={f.username}>
                  <Link to={`/title/${f.lastId}`} className="last-watched">
                    <Poster url={f.lastPoster} title={f.lastTitle} />
                    <span className="person-text">
                      <b className="one-line">{f.lastTitle}</b>
                      <small className="muted">{f.username} · {chatDay(`${f.lastDay}T12:00:00`)}</small>
                      <StaticStars value={f.lastRating} />
                    </span>
                  </Link>
                  <Link className="btn btn-sm btn-ghost" to={`${chatPath(f.username)}?title=${f.lastId}`}>{tx('Ask about it')}</Link>
                </li>
              ))}
            </ul>
          </>
        )}
        {!withTitle && friends.length > 0 && ideas.length > 0 && (
          <>
            <SectionTitle title={tx('Invite a friend to the cinema')} />
            <div className="poster-row">
              {ideas.map((t) => (
                <Link key={t.id} className="poster-card compact"
                  to={friends.length === 1 ? `${chatPath(friends[0].username)}?title=${t.id}` : `/messages?title=${t.id}`}>
                  <div className="poster-frame"><Poster url={t.posterUrl} title={t.title} /></div>
                  <span className="poster-name" title={t.title}>{t.title}</span>
                  <div className="poster-meta">{fmtCinemaDay(t.cinemaDate)}</div>
                </Link>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

const STARTERS = [tx('What are you watching?'), tx('Movie night this week?'), tx('Recommend me something!')]

const messageTime = (value) => new Date(value).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })

export function ChatPage() {
  const { username } = useParams()
  // a new conversation starts with empty state
  return <Chat key={username} username={username} />
}

function Chat({ username }) {
  usePageTitle(tx('Chat with {0}', username))
  const { user } = useAuth()
  const { refresh } = useNotifications()
  const [items, setItems] = useState(null)
  const [hasOlder, setHasOlder] = useState(false)
  const [canSend, setCanSend] = useState(true)
  const [other, setOther] = useState({}) // photo, online, last seen
  const [text, setText] = useState('')
  const [attached, setAttached] = useState(null) // a title to send along
  const [picking, setPicking] = useState(false)
  const [params, setParams] = useSearchParams()
  const titleId = params.get('title')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const listRef = useRef(null)
  const firstLoad = useRef(true)
  const path = `/messages/${encodeURIComponent(username)}`

  // messages already on screen stay; new copies replace them (read marks change)
  const merge = useCallback((incoming) => setItems((old) => {
    const byId = new Map([...(old || []), ...incoming].map((m) => [m.messageId, m]))
    return [...byId.values()].sort((a, b) => a.messageId - b.messageId)
  }), [])

  const load = useCallback(async () => {
    try {
      const d = await api(path)
      merge(d.items)
      setCanSend(d.canSend)
      setOther(d)
      if (firstLoad.current) {
        firstLoad.current = false
        setHasOlder(d.hasMore)
        refresh() // opening the chat marked its messages as read
      }
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }, [path, merge, refresh])
  usePolling(load, 4000, !!user)

  useEffect(() => {
    if (titleId) api(`/content/${encodeURIComponent(titleId)}`).then(setAttached).catch((err) => setError(err.message))
  }, [titleId])

  function detach() {
    setAttached(null)
    if (titleId) setParams({}, { replace: true })
  }

  const lastId = items?.at(-1)?.messageId
  useLayoutEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight
  }, [lastId])

  async function loadOlder() {
    try {
      const d = await api(`${path}?before=${items[0].messageId}`)
      merge(d.items)
      setHasOlder(d.hasMore)
    } catch (err) {
      setError(err.message)
    }
  }

  async function send(e) {
    e.preventDefault()
    if ((!text.trim() && !attached) || busy) return
    setBusy(true)
    setError('')
    try {
      merge([await api(path, { method: 'POST', body: { text, contentId: attached?.id } })])
      setText('')
      detach()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (!user) return <LoginFirst />
  const lastMine = items?.findLast((m) => m.mine)
  return (
    <div className="page chat">
      <header className="chat-head">
        <BackLink className="chat-back" to="/messages" label={tx('Back')}>‹</BackLink>
        <Link to={userPath(username)} className="person">
          <Avatar name={username} version={other.avatarVersion} online={other.online} />
          <span className="person-text">
            <h1>{username}</h1>
            <small className={other.online ? 'online' : 'muted'} aria-live="polite">{seenLine(other)}</small>
          </span>
        </Link>
      </header>
      <div className="chat-list" ref={listRef} role="log" aria-label={tx('Messages with {0}', username)} tabIndex={0}>
        {hasOlder && <button className="btn btn-ghost btn-sm" onClick={loadOlder}>{tx('Load older messages')}</button>}
        {!items && !error && <Loading />}
        {items?.length === 0 && (
          <Empty>
            {tx('Say hello to {0}.', username)}
            {canSend && <span className="chips">{STARTERS.map((s) => <button key={s} className="chip" onClick={() => setText(s)}>{s}</button>)}</span>}
          </Empty>
        )}
        {items?.map((m, i) => (
          <Fragment key={m.messageId}>
          {(i === 0 || chatDay(m.createdAt) !== chatDay(items[i - 1].createdAt)) && <div className="chat-day">{chatDay(m.createdAt)}</div>}
          <div className={`bubble ${m.mine ? 'mine' : ''}`}>
            {m.contentId && (
              <Link to={`/title/${m.contentId}`} className="shared-title">
                <Poster url={m.posterUrl} title={m.title} />
                <span className="person-text"><b>{m.title}</b><small>{m.year && `${m.year} · `}{m.type === 'series' ? tx('Series') : tx('Movie')}</small></span>
              </Link>
            )}
            {!(m.contentId && m.body === m.title) && <p>{m.body}</p>}
            <small>{messageTime(m.createdAt)}{m === lastMine && m.readAt ? tx(' · Read') : ''}</small>
          </div>
          </Fragment>
        ))}
      </div>
      <ErrorBox message={error} />
      {canSend && attached && (
        <div className="share-banner">
          <Poster url={attached.posterUrl} title={attached.title} />
          <span className="person-text"><small className="muted">{tx('Sending')}</small><b className="one-line">{attached.title}</b></span>
          <button className="btn btn-sm btn-ghost" onClick={detach}>{tx('Remove')}</button>
        </div>
      )}
      {picking && (
        <TitlePicker heading={tx('Send a title')} onPick={(t) => { setAttached(t); setPicking(false) }} onClose={() => setPicking(false)} />
      )}
      {canSend ? (
        <form className="inline-form" onSubmit={send}>
          <button type="button" className="btn btn-ghost" aria-label={tx('Send a title')} title={tx('Send a title')} onClick={() => setPicking(true)}><PlusIcon /></button>
          <input value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} placeholder={tx('Message')} aria-label={tx('Message to {0}', username)} autoComplete="off" />
          <button className="btn btn-primary" disabled={busy || (!text.trim() && !attached)} aria-label={tx('Send')}><SendIcon /></button>
        </form>
      ) : <p className="muted">{tx('You can only message your friends.')}</p>}
    </div>
  )
}
