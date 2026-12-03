import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth.jsx'
import { Logo } from './ui.jsx'

export function Navbar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState(params.get('q') || '')

  // keep the search box in sync with the URL on the search page
  const urlQ = location.pathname === '/' ? params.get('q') || '' : null
  useEffect(() => {
    if (urlQ !== null) setQ(urlQ)
  }, [urlQ])

  function submit(e) {
    e.preventDefault()
    setOpen(false)
    const v = q.trim()
    navigate(v ? `/?q=${encodeURIComponent(v)}` : '/')
  }

  function doLogout() {
    logout()
    setOpen(false)
    navigate('/')
  }

  const close = () => setOpen(false)

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Logo />
        <form className="nav-search" onSubmit={submit} role="search" noValidate>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search titles"
            aria-label="Search titles"
          />
          <button type="submit" aria-label="Search">
            <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
              <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2.2" />
              <path d="M20 20l-3.5-3.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
          </button>
        </form>
        <button className="nav-toggle" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span /><span /><span />
        </button>
        <nav className={`nav-links ${open ? 'open' : ''}`}>
          <NavLink to="/" end onClick={close}>Search</NavLink>
          {user && <NavLink to="/profile" onClick={close}>My Profile</NavLink>}
          {user?.role === 'admin' && <NavLink to="/admin" onClick={close}>Admin</NavLink>}
          {user ? (
            <>
              <Link to="/profile" className="nav-user" onClick={close}>
                <span className="avatar avatar-sm">{user.username[0].toUpperCase()}</span>
                {user.username}
              </Link>
              <button className="btn btn-outline" onClick={doLogout}>Log out</button>
            </>
          ) : (
            <>
              <NavLink to="/register" onClick={close}>Sign up</NavLink>
              <Link to="/login" className="btn btn-outline" onClick={close}>Log in</Link>
            </>
          )}
        </nav>
      </div>
    </header>
  )
}

export function Footer() {
  const { user } = useAuth()
  return (
    <footer className="footer">
      <Logo />
      <div className="footer-links">
        <Link to="/">Search</Link>
        {user ? <Link to="/profile">My Profile</Link> : <Link to="/login">Log in</Link>}
        {user?.role === 'admin' && <Link to="/admin">Admin</Link>}
        {!user && <Link to="/register">Sign up</Link>}
      </div>
      <small>
        This product uses the TMDB API but is not endorsed or certified by TMDB.
        <br />© {new Date().getFullYear()} Seenit · CME 3401 Database Project
      </small>
    </footer>
  )
}
