import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, qs } from '../api.js'
import { Avatar, Empty, ErrorBox, Loading, Poster } from './ui.jsx'
import { locale, tx } from '../i18n.js'

const titles = (n) => tx('{0} title{1}', n.toLocaleString(locale), n === 1 ? '' : 's')

/** A list as a stack of posters with its name; showOwner: also say who made it. */
export function ListCard({ list, showOwner = true }) {
  return (
    <Link to={`/lists/${list.listId}`} className="list-card">
      <div className="poster-stack">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i}>{list.posters[i] && <Poster url={list.posters[i]} title={list.name} />}</div>
        ))}
      </div>
      <b className="one-line" title={list.name}>{list.name}</b>
      <span className="list-meta">
        {showOwner && <><Avatar name={list.username} version={list.avatarVersion} small /><span className="one-line">{list.username}</span> · </>}
        {titles(list.itemCount)}
        {list.likeCount > 0 && tx(' · {0} like{1}', list.likeCount, list.likeCount === 1 ? '' : 's')}
        {!list.isPublic && tx(' · Private')}
      </span>
    </Link>
  )
}

/** The lists of one member. */
export function MemberLists({ username, own = false }) {
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let cancelled = false
    api(`/lists${qs({ user: username })}`)
      .then((d) => !cancelled && setItems(d.items))
      .catch((err) => !cancelled && setError(err.message))
    return () => { cancelled = true }
  }, [username])

  if (error) return <ErrorBox message={error} />
  if (!items) return <Loading />
  if (items.length === 0) return <Empty>{own ? tx('You have no lists yet.') : tx('No public lists yet.')}</Empty>
  return <div className="list-grid">{items.map((l) => <ListCard key={l.listId} list={l} showOwner={false} />)}</div>
}

/** Puts one title into my lists or takes it out again. */
export function AddToList({ contentId, title, onClose }) {
  const dialog = useRef(null)
  const [lists, setLists] = useState(null)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => setLists(await api(`/lists/mine${qs({ contentId })}`)), [contentId])

  useEffect(() => {
    dialog.current.showModal()
    load().catch((err) => setError(err.message))
  }, [load])

  async function run(work) {
    setBusy(true)
    setError('')
    try {
      await work()
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const toggle = (l) => run(() => (l.hasTitle
    ? api(`/lists/${l.listId}/items/${contentId}`, { method: 'DELETE' })
    : api(`/lists/${l.listId}/items`, { method: 'POST', body: { contentId } })))

  function create(e) {
    e.preventDefault()
    run(async () => {
      await api('/lists', { method: 'POST', body: { name, contentId } })
      setName('')
    })
  }

  return (
    <dialog className="picker" ref={dialog} onClose={onClose} aria-labelledby="add-list-title">
      <div className="picker-head">
        <h2 id="add-list-title">{tx('Add to list')}</h2>
        <button className="btn btn-ghost btn-sm" onClick={() => dialog.current.close()}>{tx('Done')}</button>
      </div>
      <p className="muted">{title}</p>
      <ErrorBox message={error} />
      {!lists && !error && <Loading />}
      <ul className="check-list">
        {lists?.map((l) => (
          <li key={l.listId}>
            <button role="checkbox" aria-checked={l.hasTitle} disabled={busy} onClick={() => toggle(l)}>
              <i aria-hidden="true">{l.hasTitle ? '✓' : ''}</i>
              <span className="one-line">{l.name}</span>
              <small className="muted">{titles(l.itemCount)}{!l.isPublic && tx(' · Private')}</small>
            </button>
          </li>
        ))}
      </ul>
      <form className="inline-form" onSubmit={create}>
        <input value={name} maxLength={100} onChange={(e) => setName(e.target.value)} placeholder={tx('New list')} aria-label={tx('Name of the new list')} />
        <button className="btn btn-primary" disabled={busy || !name.trim()}>{tx('Create')}</button>
      </form>
    </dialog>
  )
}
