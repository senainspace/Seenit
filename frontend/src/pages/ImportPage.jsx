import { useRef, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import { BackLink, ErrorBox } from '../components/ui.jsx'
import { usePageTitle } from '../hooks.js'
import { locale, tx } from '../i18n.js'

const films = (n) => tx('{0} film{1}', n.toLocaleString(locale), n === 1 ? '' : 's')

function Result({ result }) {
  const { found, reviews, watchlist, unrated, missing } = result
  const nothingNew = reviews === 0 && watchlist === 0
  return (
    <div className="panel" role="status">
      <h2>{found === 0 ? tx('No films found') : nothingNew ? tx('Nothing new to add') : tx('Your films are here')}</h2>
      <p>
        {found === 0
          ? tx('This profile has no public diary entries yet.')
          : nothingNew
            ? tx('Read {0}, but none of them is new and rated.', films(found))
            : <>{tx('Added')}{' '}<b>{films(reviews)}</b>{' '}{tx('with your ratings and')}{' '}<b>{films(watchlist)}</b>{' '}{tx('to your watchlist.')}</>}
      </p>
      {unrated.length > 0 && (
        <details>
          <summary>{tx('{0} without a rating', films(unrated.length))}</summary>
          <p className="muted">{tx('Seenit counts a film as watched when it has a rating. Open one to rate it.')}</p>
          <ul>{unrated.map((t) => <li key={t.id}><Link to={`/title/${t.id}/review`}>{t.title}</Link>{t.year && ` (${t.year})`}</li>)}</ul>
        </details>
      )}
      {missing.length > 0 && (
        <details>
          <summary>{tx('{0} not found on Seenit', films(missing.length))}</summary>
          <ul>{missing.map((t, i) => <li key={i}>{t}</li>)}</ul>
        </details>
      )}
      <div className="form-actions"><Link className="btn btn-primary" to="/profile">{tx('Open my profile')}</Link></div>
    </div>
  )
}

export default function ImportPage() {
  usePageTitle(tx('Bring your films'))
  const { user } = useAuth()
  const [params] = useSearchParams()
  const first = params.has('first') // straight after signing up
  const input = useRef(null)
  const [link, setLink] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)

  if (!user) return <Navigate to="/login?next=/import" replace />

  async function run(name, path, body) {
    setBusy(name)
    setError('')
    setResult(null)
    try {
      setResult(await api(path, { method: 'POST', body }))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy('')
    }
  }

  function chooseFile(e) {
    const file = e.target.files[0]
    e.target.value = '' // so the same file can be chosen again
    if (file) run('file', '/import/letterboxd/file', file)
  }

  return (
    <div className="page import-page">
      {!first && <BackLink to="/profile/settings" />}
      <div className="title-row">
        <h1>{first ? tx('Welcome, {0}. Bring your films', user.username) : tx('Bring your films')}</h1>
        {first && !result && <Link className="btn btn-ghost" to="/">{tx('Skip')}</Link>}
      </div>
      <p className="muted">{tx('Already on Letterboxd? Add your films here. Ratings and reviews you wrote on Seenit are never changed.')}</p>
      <ErrorBox message={error} />
      {result && <Result result={result} />}

      <form className="panel" onSubmit={(e) => { e.preventDefault(); run('link', '/import/letterboxd', { link }) }}>
        <h2>{tx('With your Letterboxd link')}</h2>
        <p className="muted">{tx('Quick: adds your latest diary entries, with ratings and reviews. Letterboxd shares only the newest ones this way.')}</p>
        <div className="inline-form">
          <input aria-label={tx('Letterboxd profile link')} placeholder="letterboxd.com/yourname" autoCapitalize="none" autoCorrect="off" spellCheck="false"
            value={link} onChange={(e) => setLink(e.target.value)} />
          <button className="btn btn-primary" disabled={!!busy || !link.trim()}>{busy === 'link' ? tx('Adding…') : tx('Add films')}</button>
        </div>
      </form>

      <div className="panel">
        <h2>{tx('With your Letterboxd file')}</h2>
        <p className="muted">{tx('Complete: every rating and review, and your whole watchlist.')}</p>
        <ol>
          <li>{tx('Open')}{' '}<a href="https://letterboxd.com/settings/data/" target="_blank" rel="noreferrer">{tx('your data settings on Letterboxd')}</a>{' '}{tx('and choose “Export your data”.')}</li>
          <li>{tx('Choose the ZIP file here, just as it was downloaded.')}</li>
        </ol>
        <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => input.current.click()}>{busy === 'file' ? tx('Adding…') : tx('Choose file')}</button>
        <input ref={input} type="file" accept=".zip,application/zip" hidden aria-label={tx('Letterboxd export file')} onChange={chooseFile} />
      </div>

      <div className="panel">
        <h2>{tx('Series from Serializd')}</h2>
        <p className="muted">{tx('Serializd does not let other apps read profiles. Open a series here and use “Mark all watched” on its Episodes tab.')}</p>
        <Link className="btn btn-ghost" to="/?type=series">{tx('Find a series')}</Link>
      </div>
    </div>
  )
}
