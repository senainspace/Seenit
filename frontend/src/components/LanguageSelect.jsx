import { LANGUAGES, chooseLang, lang, tx } from '../i18n.js'

// both names stay in their own language, so everyone finds theirs
export default function LanguageSelect() {
  return (
    <select className="language" aria-label={tx('Language')} value={lang} onChange={(e) => chooseLang(e.target.value)}>
      {LANGUAGES.map((l) => <option key={l.id} value={l.id} lang={l.id}>{l.name}</option>)}
    </select>
  )
}
