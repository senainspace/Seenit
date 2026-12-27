import { useRef, useState } from 'react'
import { Link, useNavigate, useOutletContext } from 'react-router-dom'
import { api, coverUrl } from '../api.js'
import { useAuth } from '../auth.jsx'
import PhotoCropper from '../components/PhotoCropper.jsx'
import { Avatar, ErrorBox, SuccessBox } from '../components/ui.jsx'
import { usePageTitle } from '../hooks.js'
import { THEMES, chooseTheme, currentTheme } from '../themes.js'
import { cutPicture, loadPicture, releasePicture } from '../photo.js'
import LanguageSelect from '../components/LanguageSelect.jsx'
import { tx } from '../i18n.js'

const swatch = (t) => ({ background: `linear-gradient(135deg, ${t.light}, ${t.main}, ${t.deep})` })

function ThemePanel() {
  const dialog = useRef(null)
  const [chosen, setChosen] = useState(currentTheme)
  function choose(theme) {
    chooseTheme(theme)
    setChosen(theme)
  }
  return (
    <div className="panel theme-row">
      <h2>{tx('Colour theme')}</h2>
      <button type="button" className="btn btn-ghost" aria-haspopup="dialog" onClick={() => dialog.current.showModal()}>
        <i className="swatch" style={swatch(chosen)} />{tx(chosen.name)}
      </button>
      <dialog className="picker theme-picker" ref={dialog} aria-labelledby="theme-title"
        onClick={(e) => e.target === dialog.current && dialog.current.close()}>
        <div className="picker-head">
          <h2 id="theme-title">{tx('Colour theme')}</h2>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => dialog.current.close()}>{tx('Done')}</button>
        </div>
        <div className="themes">
          {THEMES.map((t) => (
            <button key={t.id} type="button" aria-pressed={t.id === chosen.id} onClick={() => choose(t)}>
              <i className="swatch" style={swatch(t)} />{tx(t.name)}
            </button>
          ))}
        </div>
      </dialog>
    </div>
  )
}

// One panel with its own form, error and success message.
function FormPanel({ title, text, button, danger = false, onSubmit, children }) {
  const [state, setState] = useState({ busy: false, error: '', done: '' })
  async function submit(e) {
    e.preventDefault()
    setState({ busy: true, error: '', done: '' })
    try {
      const done = await onSubmit()
      setState({ busy: false, error: '', done: done || '' })
    } catch (err) {
      setState({ busy: false, error: err.message, done: '' })
    }
  }
  return (
    <form className={`panel ${danger ? 'panel-danger' : ''}`} onSubmit={submit} noValidate>
      <h2>{title}</h2>
      {text && <p className="muted">{text}</p>}
      {children}
      <ErrorBox message={state.error} />
      <SuccessBox message={state.done} />
      <button className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} disabled={state.busy}>{state.busy ? tx('Please wait…') : button}</button>
    </form>
  )
}

function Field({ id, label, ...input }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} {...input} />
    </div>
  )
}

// The photo and the background: choose a file, then the part of it to use.
function PicturePanel({ title, text, path, version, width, height, maxBytes, round = false, reload, children }) {
  const input = useRef(null)
  const [picture, setPicture] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function run(work) {
    setBusy(true)
    setError('')
    try {
      await work()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  function choose(e) {
    const file = e.target.files[0]
    e.target.value = '' // so the same file can be chosen again
    if (file) run(async () => setPicture(await loadPicture(file)))
  }

  function close() {
    releasePicture(picture)
    setPicture(null)
  }

  async function save(box) {
    await api(path, { method: 'PUT', body: await cutPicture(picture, box, width, height, maxBytes) })
    close()
    run(reload)
  }

  async function remove() {
    await api(path, { method: 'DELETE' })
    await reload()
  }

  return (
    <div className="panel">
      <h2>{title}</h2>
      <div className={round ? 'photo-row' : 'cover-row'}>
        {children}
        <div>
          <p className="muted">{text}</p>
          <div className="profile-actions">
            <button className="btn btn-primary" disabled={busy} onClick={() => input.current.click()}>
              {busy ? tx('Please wait…') : version ? tx('Change') : tx('Choose picture')}
            </button>
            {version && <button className="btn btn-ghost" disabled={busy} onClick={() => run(remove)}>{tx('Remove')}</button>}
          </div>
          <input ref={input} type="file" accept="image/*" hidden aria-label={title} onChange={choose} />
        </div>
      </div>
      <ErrorBox message={error} />
      {picture && <PhotoCropper picture={picture} heading={title} aspect={width / height} round={round} onSave={save} onClose={close} />}
    </div>
  )
}

export default function SettingsPage() {
  usePageTitle(tx('Settings'))
  const { data, reload } = useOutletContext()
  const { profile } = data
  const { user, updateToken, logout } = useAuth()
  const navigate = useNavigate()
  const [bio, setBio] = useState(data.user.bio || '')
  const [email, setEmail] = useState(data.user.email)
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' })
  const [deletePw, setDeletePw] = useState('')

  async function saveBio() {
    await api('/profile/bio', { method: 'PUT', body: { bio } })
    await reload()
    return tx('Your profile was saved.')
  }

  async function saveEmail() {
    await api('/profile', { method: 'PUT', body: { email } })
    await reload()
    return tx('Your email was changed.')
  }

  async function savePassword() {
    if (pw.next !== pw.confirm) throw new Error(tx('The new passwords do not match.'))
    const res = await api('/profile/password', { method: 'PUT', body: { currentPassword: pw.current, newPassword: pw.next } })
    updateToken(res.token)
    setPw({ current: '', next: '', confirm: '' })
    return tx('Your password was changed. Other devices were logged out.')
  }

  async function deleteAccount() {
    if (!window.confirm(tx('Delete your account for good? Your reviews, messages and progress cannot be restored.'))) return
    await api('/profile/delete', { method: 'POST', body: { password: deletePw } })
    navigate('/')
    logout()
  }

  const setP = (k) => (e) => setPw({ ...pw, [k]: e.target.value })
  return (
    <div className="subpage">
      <ThemePanel />
      <div className="panel theme-row">
        <h2>{tx('Language')}</h2>
        <LanguageSelect />
      </div>
      <PicturePanel title={tx('Profile photo')} text={tx('You choose which part is shown. Everyone can see it.')} path="/profile/avatar"
        version={profile.avatarVersion} width={320} height={320} maxBytes={300 * 1024} round reload={reload}>
        <Avatar name={profile.username} version={profile.avatarVersion} large />
      </PicturePanel>
      <PicturePanel title={tx('Profile background')} text={tx('A wide picture at the top of your profile. Everyone can see it.')} path="/profile/cover"
        version={profile.coverVersion} width={1500} height={500} maxBytes={700 * 1024} reload={reload}>
        {profile.coverVersion && <img className="cover-preview" src={coverUrl(profile.username, profile.coverVersion)} alt="" />}
      </PicturePanel>
      <div className="panel">
        <h2>{tx('Letterboxd')}</h2>
        <p className="muted">{tx('Bring your films, ratings, reviews and watchlist to Seenit.')}</p>
        <Link className="btn btn-primary" to="/import">{tx('Bring my films')}</Link>
      </div>
      <FormPanel title={tx('About you')} text={tx('Shown on your public profile.')} button={tx('Save')} onSubmit={saveBio}>
        <div className="field">
          <label htmlFor="bio">{tx('Short text ({0} characters left)', 300 - bio.length)}</label>
          <textarea id="bio" rows={3} maxLength={300} value={bio} onChange={(e) => setBio(e.target.value)} />
        </div>
      </FormPanel>
      <FormPanel title={tx('Email')} text={tx('Only you and the administrators can see your email.')} button={tx('Save email')} onSubmit={saveEmail}>
        <Field id="s-email" label={tx('Email')} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </FormPanel>
      <FormPanel title={tx('Password')} button={tx('Change password')} onSubmit={savePassword}>
        <Field id="s-current" label={tx('Current password')} type="password" autoComplete="current-password" value={pw.current} onChange={setP('current')} />
        <Field id="s-new" label={tx('New password (at least 6 characters)')} type="password" autoComplete="new-password" value={pw.next} onChange={setP('next')} />
        <Field id="s-confirm" label={tx('Repeat the new password')} type="password" autoComplete="new-password" value={pw.confirm} onChange={setP('confirm')} />
      </FormPanel>
      <div className="panel">
        <h2>{tx('Account')}</h2>
        <div className="form-actions">
          {user?.role === 'admin' && <Link className="btn" to="/admin">{tx('Open admin')}</Link>}
          <button className="btn" onClick={() => { logout(); navigate('/') }}>{tx('Log out')}</button>
        </div>
      </div>
      <FormPanel title={tx('Delete account')} text={tx('Deletes your account, reviews, messages, watchlist and progress. This cannot be undone.')}
        button={tx('Delete my account')} danger onSubmit={deleteAccount}>
        <Field id="s-delete" label={tx('Your password')} type="password" autoComplete="current-password" value={deletePw} onChange={(e) => setDeletePw(e.target.value)} />
      </FormPanel>
    </div>
  )
}
