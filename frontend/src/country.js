import zones from './zones.js'
import { locale } from './i18n.js'

/** Country code of a time zone, e.g. Europe/Istanbul -> TR; undefined when unknown. */
export function countryOf(timeZone) {
  const line = zones.split('\n').find((l) => l.split(' ').indexOf(timeZone) > 0)
  return line?.slice(0, 2)
}

/** The visitor's country, from the clock of the device: no permission needed, and no location leaves it. */
export const myCountry = countryOf(Intl.DateTimeFormat().resolvedOptions().timeZone)

export const countryName = (code) => new Intl.DisplayNames(locale, { type: 'region' }).of(code)
