import { useCallback, useEffect, useRef, useState } from 'react'
import { api, qs } from '../api.js'
import { fullName, locate, mapUrl, nearest, savedPlace, savePlace, showtimesUrl } from '../cinemas.js'
import { myCountry } from '../country.js'
import { Empty, ErrorBox, Loading } from './ui.jsx'
import { tx } from '../i18n.js'

// The cinemas of the visitor's country and the ones around the chosen place (null until a place is chosen).
export function useCinemas() {
  const [country, setCountry] = useState(null)
  const [error, setError] = useState('')
  const [place, setPlace] = useState(savedPlace)

  // browsers keep the list for a day; raise v when its content changes
  const load = useCallback(() => {
    api(`/cinemas${qs({ region: myCountry, v: 2 })}`).then((c) => { setCountry(c); setError('') }).catch((err) => setError(err.message))
  }, [])
  useEffect(load, [load])

  function choose(next) {
    savePlace(next)
    setPlace(next)
  }
  return { country, error, load, place, choose, near: country && place ? nearest(country.cinemas, place) : null }
}

export function PlaceChooser({ cities, place, onChoose }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const sorted = [...cities].sort((a, b) => a.name.localeCompare(b.name))

  async function mine() {
    setBusy(true)
    setError('')
    try {
      onChoose(await locate())
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="place-chooser">
        <button type="button" className={`chip ${place && !place.name ? 'active' : ''}`} disabled={busy} onClick={mine}>
          {busy ? tx('Finding you…') : tx('Near me')}
        </button>
        <select aria-label={tx('City')} value={place?.name || ''} onChange={(e) => {
          setError('')
          onChoose(cities.find((c) => c.name === e.target.value))
        }}>
          <option value="" disabled>{tx('Choose a city')}</option>
          {sorted.map((c) => <option key={c.name}>{c.name}</option>)}
        </select>
      </div>
      <ErrorBox message={error} />
    </>
  )
}

const distance = (d) => (d < 1 ? `${Math.max(1, Math.round(d * 10)) * 100} m` : tx('{0} km', d.toFixed(d < 10 ? 1 : 0)))

export function CinemaList({ near, place }) {
  return (
    <>
      {near?.length === 0 && <Empty>{tx('No cinemas were found within 30 km. Try another city.')}</Empty>}
      {near?.length > 0 && (
        <ul className="cinema-list">
          {near.map((c) => (
            <li key={c.id}>
              <div>
                <b>{c.name}</b>
                <small>{[c.area, !place.name && tx('{0} from you', distance(c.km))].filter(Boolean).join(' · ')}</small>
              </div>
              <a href={mapUrl(c)} target="_blank" rel="noreferrer" aria-label={tx('{0} on the map', fullName(c))}>{tx('Map')}</a>
              <a className="btn btn-ghost btn-sm" href={c.page || showtimesUrl(fullName(c), myCountry)} target="_blank" rel="noreferrer"
                aria-label={tx('Showtimes of {0}', fullName(c))}>{tx('Showtimes')}</a>
            </li>
          ))}
        </ul>
      )}
      <p className="muted map-credit">
        {tx('Cinemas from')}{' '}<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">{tx('© OpenStreetMap contributors')}</a>{tx('. Some may be missing.')}
      </p>
    </>
  )
}

// On the page of a film in cinemas: choose one nearby and open its own site.
export function ShowtimesDialog({ title, onClose }) {
  const dialog = useRef(null)
  const { country, error, load, place, choose, near } = useCinemas()
  useEffect(() => {
    dialog.current.showModal()
  }, [])
  return (
    <dialog className="picker" ref={dialog} onClose={onClose} aria-labelledby="showtimes-title"
      onClick={(e) => e.target === dialog.current && dialog.current.close()}>
      <div className="picker-head">
        <h2 id="showtimes-title">{tx('Where to see {0}', title)}</h2>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => dialog.current.close()}>{tx('Close')}</button>
      </div>
      {error ? <ErrorBox message={error} onRetry={load} /> : !country ? <Loading /> : (
        <>
          <PlaceChooser cities={country.cities} place={place} onChoose={choose} />
          <CinemaList near={near} place={place} />
        </>
      )}
    </dialog>
  )
}

// Under "Where did you watch it?": the nearest cinemas as buttons.
export function CinemaChips({ value, onChange, nameOf }) {
  const { country, near, place, choose } = useCinemas()
  if (!country?.cities.length) return null // still loading, or no list: the place can be typed
  const names = [...new Set((near || []).map(nameOf))].slice(0, 5)
  return (
    <div className="cinema-chips">
      <PlaceChooser cities={country.cities} place={place} onChoose={choose} />
      {names.length > 0 && (
        <div className="chips">
          {names.map((n) => (
            <button key={n} type="button" className={`chip ${value === n ? 'active' : ''}`} aria-pressed={value === n}
              onClick={() => onChange(value === n ? 'Cinema' : n)}>{n}</button>
          ))}
        </div>
      )}
    </div>
  )
}
