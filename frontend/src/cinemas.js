import { tx } from './i18n.js'

// Cinemas around a place. The distance is worked out here, so the visitor's location never leaves the device.
const KEY = 'seenit_place'
const RADIUS = 30 // km

export function km(a, b) {
  const y = (b.lat - a.lat) * 111.2
  const x = (b.lon - a.lon) * 111.2 * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180)
  return Math.hypot(x, y)
}

export const nearest = (cinemas, place) => cinemas
  .map((c) => ({ ...c, km: km(place, c) }))
  .filter((c) => c.km <= RADIUS)
  .sort((a, b) => a.km - b.km)

export const fullName = (c) => (c.area && !c.name.includes(c.area) ? `${c.name}, ${c.area}` : c.name).slice(0, 80)

export const showtimesUrl = (what, country) =>
  `https://www.google.com/search?${new URLSearchParams({ q: `${what} ${country === 'TR' ? 'seansları' : 'showtimes'}` })}`

export const mapUrl = (c) => `https://www.google.com/maps/search/?${new URLSearchParams({ api: 1, query: `${c.lat},${c.lon}` })}`

/** The chosen place on this device: {name, lat, lon}; without a name it is the visitor's own location. */
export function savedPlace() {
  try {
    const place = JSON.parse(localStorage.getItem(KEY))
    return Number.isFinite(place?.lat) && Number.isFinite(place?.lon) ? place : null
  } catch {
    return null
  }
}

export const savePlace = (place) => localStorage.setItem(KEY, JSON.stringify(place))

/** Asks the browser for the location; kept to about 100 metres. */
export function locate() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error(tx('This browser cannot share your location. Please choose a city.')))
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: Number(coords.latitude.toFixed(3)), lon: Number(coords.longitude.toFixed(3)) }),
      (err) => reject(new Error(err.code === 1
        ? tx('Location is turned off for this site. Please choose a city.')
        : tx('Your location was not found. Please choose a city.'))),
      { timeout: 10000, maximumAge: 600000 },
    )
  })
}
