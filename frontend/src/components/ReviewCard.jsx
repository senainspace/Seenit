import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { api, fmtRecent } from '../api.js'
import { watchLine } from '../diary.js'
import { useAuth } from '../auth.jsx'
import { threads } from '../threads.js'
import { HeartIcon, MessageIcon } from './icons.jsx'
import { Avatar, ErrorBox, Loading, StaticStars, userPath } from './ui.jsx'
import { tx } from '../i18n.js'

// to: the reply being answered; without it the text answers the review
function ReplyForm({ reviewId, to, onSent }) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const label = to ? tx('Reply to {0}', to.username) : tx('Write a reply')

  async function submit(e) {
    e.preventDefault()
    if (!text.trim()) return
    setBusy(true)
    setError('')
    try {
      await api(`/reviews/${reviewId}/replies`, { method: 'POST', body: { text, parentId: to?.replyId } })
      setText('')
      await onSent()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="inline-form" onSubmit={submit}>
      <input value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} placeholder={label} aria-label={label} autoFocus={!!to} />
      <button className="btn btn-primary" disabled={busy || !text.trim()}>{busy ? tx('Sending…') : tx('Reply')}</button>
      <ErrorBox message={error} />
    </form>
  )
}

function Replies({ reviewId, onCount }) {
  const { user } = useAuth()
  const location = useLocation()
  const [items, setItems] = useState(null)
  const [answering, setAnswering] = useState(null) // replyId with an open form
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      const list = await api(`/reviews/${reviewId}/replies`)
      setItems(list)
      setAnswering(null)
      onCount(list.length)
    } catch (err) {
      setError(err.message)
    }
  }, [reviewId, onCount])

  useEffect(() => { load() }, [load])

  async function remove(reply) {
    if (!window.confirm(tx('Delete this reply?'))) return
    try {
      await api(`/replies/${reply.replyId}`, { method: 'DELETE' })
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="replies">
      {!items && !error && <Loading text={tx('Loading replies…')} />}
      {items && threads(items).map(({ reply: r, nested, answers }) => (
        <div className={`reply ${nested ? 'nested' : ''}`} key={r.replyId}>
          <Avatar name={r.username} version={r.avatarVersion} small />
          <div>
            <Link className="review-user" to={userPath(r.username)}>{r.username}</Link>
            <span className="review-date">{fmtRecent(r.createdAt)}</span>
            <p>{answers && <Link to={userPath(answers)}>@{answers}</Link>} {r.replyText}</p>
            {user && (
              <div className="review-tools">
                <button aria-expanded={answering === r.replyId} aria-label={tx('Reply to {0}', r.username)}
                  onClick={() => setAnswering(answering === r.replyId ? null : r.replyId)}>{tx('Reply')}</button>
                {(user.userId === r.userId || user.role === 'admin') && <button className="danger" onClick={() => remove(r)}>{tx('Delete')}</button>}
              </div>
            )}
            {answering === r.replyId && <ReplyForm reviewId={reviewId} to={r} onSent={load} />}
          </div>
        </div>
      ))}
      <ErrorBox message={error} />
      {user ? <ReplyForm reviewId={reviewId} onSent={load} /> : (
        <p className="muted"><Link to={`/login?next=${encodeURIComponent(location.pathname)}`}>{tx('Log in')}</Link>{' '}{tx('to reply.')}</p>
      )}
    </div>
  )
}

// a long review shows its first lines; "Read more" appears only when something is hidden
function ReviewText({ text }) {
  const box = useRef(null)
  const [open, setOpen] = useState(false)
  const [cut, setCut] = useState(false)

  useEffect(() => {
    if (open) return undefined
    const measure = () => box.current && setCut(box.current.scrollHeight > box.current.clientHeight + 1)
    const observer = new ResizeObserver(measure) // also runs once at the start
    observer.observe(box.current)
    return () => observer.disconnect()
  }, [text, open])

  return (
    <>
      <p ref={box} className={open ? '' : 'review-cut'}>{text}</p>
      {(cut || open) && (
        <button className="review-more" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? tx('Show less') : tx('Read more')}</button>
      )}
    </>
  )
}

// showTitle: also name the movie or series (feed and member pages); onDeleted: refresh the page around it
export default function ReviewCard({ r, showTitle = false, onDeleted }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [like, setLike] = useState({ likedByMe: r.likedByMe, likeCount: r.likeCount })
  const [replyCount, setReplyCount] = useState(r.replyCount)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [deleted, setDeleted] = useState(false)
  const mine = user?.userId === r.userId

  async function remove() {
    if (!window.confirm(mine
      ? tx('Delete your review of {0}? Your rating and its likes and replies are deleted too.', r.title)
      : tx('Delete the review by {0}?', r.username))) return
    setBusy(true)
    setError('')
    try {
      await api(mine ? `/content/${r.contentId}/review` : `/admin/reviews/${r.reviewId}`, { method: 'DELETE' })
      setDeleted(true)
      onDeleted?.()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  async function toggleLike() {
    if (!user) return navigate(`/login?next=${encodeURIComponent(location.pathname)}`)
    setBusy(true)
    setError('')
    try {
      setLike(await api(`/reviews/${r.reviewId}/like`, { method: like.likedByMe ? 'DELETE' : 'POST' }))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (deleted) return null
  return (
    <article className="review-card">
      <Avatar name={r.username} version={r.avatarVersion} small />
      <div>
        <div className="review-head">
          <Link className="review-user" to={userPath(r.username)}>{r.username}</Link>
          {showTitle && <Link className="review-title" to={`/title/${r.contentId}`}>{r.title}</Link>}
          <StaticStars value={r.rating} />
          <span className="rating-number" aria-hidden="true">{r.rating}</span>
          <span className="review-date">
            {watchLine(r)}
          </span>
        </div>
        {r.reviewText && <ReviewText text={r.reviewText} />}
        <div className="review-tools">
          <button className={like.likedByMe ? 'liked' : ''} aria-pressed={like.likedByMe} disabled={busy} onClick={toggleLike}
            aria-label={tx('Like the review by {0}, {1} likes', r.username, like.likeCount)}>
            <HeartIcon filled={like.likedByMe} /> {like.likeCount}
          </button>
          <button aria-expanded={open} onClick={() => setOpen(!open)}
            aria-label={tx('Replies to the review by {0}, {1}', r.username, replyCount)}>
            <MessageIcon size={18} /> {replyCount === 0 ? tx('Reply') : replyCount}
          </button>
          {mine && <Link to={`/title/${r.contentId}/review`}>{tx('Edit')}</Link>}
          {(mine || user?.role === 'admin') && (
            <button className="danger" disabled={busy} onClick={remove} aria-label={tx('Delete the review by {0}', r.username)}>{tx('Delete')}</button>
          )}
        </div>
        <ErrorBox message={error} />
        {open && <Replies reviewId={r.reviewId} onCount={setReplyCount} />}
      </div>
    </article>
  )
}
