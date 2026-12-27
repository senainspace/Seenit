import { CinemaList, PlaceChooser, useCinemas } from '../components/Cinemas.jsx'
import { BackLink, Empty, ErrorBox, Loading } from '../components/ui.jsx'
import { countryName, myCountry } from '../country.js'
import { usePageTitle } from '../hooks.js'
import { tx } from '../i18n.js'

export default function CinemasPage() {
  usePageTitle(tx('Cinemas'))
  const { country, error, load, place, choose, near } = useCinemas()

  return (
    <div className="page cinemas-page">
      <BackLink to="/" />
      <h1>{place?.name ? tx('Cinemas in {0}', place.name) : tx('Cinemas near you')}</h1>
      <p className="muted">{tx('Showtimes opens the cinema’s own page, or a Google search when it is not known. Your location stays on this device.')}</p>
      {error ? <ErrorBox message={error} onRetry={load} /> : !country ? <Loading /> : (
        <>
          {country.cinemas.length === 0
            ? <Empty>{tx('No cinemas are known in {0} yet.', myCountry ? countryName(myCountry) : tx('your country'))}</Empty>
            : <PlaceChooser cities={country.cities} place={place} onChoose={choose} />}
          <CinemaList near={near} place={place} />
        </>
      )}
    </div>
  )
}
