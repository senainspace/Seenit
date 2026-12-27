import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import { usePageTitle } from '../hooks.js'
import { BackLink, ErrorBox, Logo, SuccessBox } from '../components/ui.jsx'
import { tx } from '../i18n.js'

function safeNext(next) {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/'
}

export function LoginPage() {
  usePageTitle(tx('Log in'))
  const { login } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [username, setUsername] = useState(params.get('username') || '')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    const errs = {}
    if (!username.trim()) errs.username = tx('Please enter your username.')
    if (!password) errs.password = tx('Please enter your password.')
    setErrors(errs)
    setError('')
    if (Object.keys(errs).length) return
    setBusy(true)
    try {
      await login(username.trim(), password)
      navigate(safeNext(params.get('next')), { replace: true })
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <BackLink to="/" />
        <Logo />
        <h1>{tx('Welcome back')}</h1>
        <p className="sub">{tx('Log in to review, track episodes and keep a watchlist.')}</p>
        <SuccessBox message={params.get('registered') ? tx('Account created! You can log in now.') : ''} />
        <ErrorBox message={error} />
        <form onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="username">{tx('Username')}</label>
            <input id="username" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} autoFocus />
            {errors.username && <span className="field-error">{errors.username}</span>}
          </div>
          <div className="field">
            <label htmlFor="password">{tx('Password')}</label>
            <input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            {errors.password && <span className="field-error">{errors.password}</span>}
          </div>
          <button className="btn btn-primary btn-block" disabled={busy}>{busy ? tx('Logging in…') : tx('Log in')}</button>
        </form>
        <p className="auth-switch">
          {tx('No account yet?')}{' '}<Link to={params.get('next') ? `/register?next=${encodeURIComponent(params.get('next'))}` : '/register'}>{tx('Sign up')}</Link>
        </p>
      </div>
    </div>
  )
}

export function RegisterPage() {
  usePageTitle(tx('Sign up'))
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = params.get('next')
  const [form, setForm] = useState({ username: '', email: '', password: '', confirm: '' })
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  function validate() {
    const errs = {}
    const u = form.username.trim()
    if (u.length < 3 || u.length > 50) errs.username = tx('Username must be between 3 and 50 characters.')
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim())) errs.email = tx('Please enter a valid email address.')
    if (form.password.length < 6) errs.password = tx('Password must be at least 6 characters.')
    if (form.confirm !== form.password) errs.confirm = tx('Passwords do not match.')
    return errs
  }

  async function submit(e) {
    e.preventDefault()
    const errs = validate()
    setErrors(errs)
    setError('')
    if (Object.keys(errs).length) return
    setBusy(true)
    try {
      const u = await api('/register', {
        method: 'POST',
        body: { username: form.username.trim(), email: form.email.trim(), password: form.password },
      })
      navigate(`/login?registered=1&username=${encodeURIComponent(u.username)}&next=${encodeURIComponent(next || '/import?first')}`, { replace: true })
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <BackLink to="/" />
        <Logo />
        <h1>{tx('Create your account')}</h1>
        <p className="sub">{tx('Join Seenit and start tracking what you watch.')}</p>
        <ErrorBox message={error} />
        <form onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="r-username">{tx('Username')}</label>
            <input id="r-username" autoComplete="username" value={form.username} onChange={set('username')} autoFocus />
            {errors.username && <span className="field-error">{errors.username}</span>}
          </div>
          <div className="field">
            <label htmlFor="r-email">{tx('Email')}</label>
            <input id="r-email" type="email" autoComplete="email" value={form.email} onChange={set('email')} />
            {errors.email && <span className="field-error">{errors.email}</span>}
          </div>
          <div className="field">
            <label htmlFor="r-password">{tx('Password')}</label>
            <input id="r-password" type="password" autoComplete="new-password" value={form.password} onChange={set('password')} />
            {errors.password && <span className="field-error">{errors.password}</span>}
          </div>
          <div className="field">
            <label htmlFor="r-confirm">{tx('Confirm password')}</label>
            <input id="r-confirm" type="password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} />
            {errors.confirm && <span className="field-error">{errors.confirm}</span>}
          </div>
          <button className="btn btn-primary btn-block" disabled={busy}>{busy ? tx('Creating account…') : tx('Sign up')}</button>
        </form>
        <p className="auth-switch">
          {tx('Already have an account?')}{' '}<Link to="/login">{tx('Log in')}</Link>
        </p>
      </div>
    </div>
  )
}
