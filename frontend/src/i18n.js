import tr from './tr.js'

const KEY = 'seenit_lang'
export const LANGUAGES = [{ id: 'en', name: 'English' }, { id: 'tr', name: 'Türkçe' }]

// the visitor's choice, else the language of the browser (tests have no page: English)
function pick() {
  if (typeof document === 'undefined') return 'en'
  const saved = localStorage.getItem(KEY)
  return saved || (navigator.language?.startsWith('tr') ? 'tr' : 'en')
}
export const lang = pick()
export const locale = lang === 'tr' ? 'tr-TR' : 'en-GB' // dates and numbers
if (typeof document !== 'undefined') document.documentElement.lang = lang

// texts are read once while the app starts, so a new language needs a fresh page
export function chooseLang(id) {
  localStorage.setItem(KEY, id)
  window.location.reload()
}

const own = (text) => Object.hasOwn(tr, text)
const fill = (text, values) => text.replace(/\{(\d)\}/g, (_, i) => {
  const v = values[i]
  return v === null || v === undefined || typeof v === 'boolean' ? '' : v
})

/** The English text is the key: tx('Delete {0}?', name). A text without a translation stays English. */
export function translate(to, text, ...values) {
  return fill(to === 'tr' && own(text) ? tr[text] : String(text ?? ''), values)
}
export const tx = (text, ...values) => translate(lang, text, ...values)

// plural(3, 'title') is "3 titles"
export const plural = (n, one, many = `${one}s`) => tx(`{0} ${n === 1 ? one : many}`, n.toLocaleString(locale))

// messages of the API that carry a name or number
const PATTERNS = ['A list can hold {0} titles.', '{0} cannot be empty.', '{0} is required (max 50 characters).',
  '{0} is too long (max {1} characters).', '{0} must start with http:// or https://.']
  .map((text) => [text, new RegExp(`^${text.replace(/[.*+?^$()|[\]\\/]/g, '\\$&').replace(/\{\d\}/g, '(.+)')}$`)])

export function translateServer(to, message) {
  if (own(message)) return translate(to, message)
  for (const [text, re] of PATTERNS) {
    const m = re.exec(message)
    if (m) return translate(to, text, ...m.slice(1).map((v) => translate(to, v)))
  }
  return message
}
export const txServer = (message) => translateServer(lang, message)

// "Cinema" is stored in English; every other place is what the member typed
export const placeName = (place) => (place === 'Cinema' ? tx(place) : place)
