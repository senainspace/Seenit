import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth.jsx'
import { useNotifications } from '../notifications.jsx'
import { FriendsIcon, HomeIcon, ListIcon, MessageIcon, PersonIcon } from './icons.jsx'
import { Avatar, Logo } from './ui.jsx'
import LanguageSelect from './LanguageSelect.jsx'
import { tx } from '../i18n.js'

function Count({ n, label }) {
  return n > 0 ? <span className="count" aria-label={`${n} ${label}`}>{n > 99 ? '99+' : n}</span> : null
}

// Phone navigation, within thumb reach. Hidden on wide screens, where the top bar has the same links.
export function BottomNav() {
  const { user } = useAuth()
  const { unreadMessages, friendRequests } = useNotifications()
  return (
    <nav className="bottom-nav" aria-label={tx('Main')}>
      <NavLink to="/" end><HomeIcon />{tx('Browse')}</NavLink>
      <NavLink to="/lists"><ListIcon />{tx('Lists')}</NavLink>
      {user && <NavLink to="/friends"><FriendsIcon />{tx('Friends')}<Count n={friendRequests} label={tx('friend requests')} /></NavLink>}
      {user && <NavLink to="/messages"><MessageIcon />{tx('Messages')}<Count n={unreadMessages} label={tx('unread messages')} /></NavLink>}
      {user ? <NavLink to="/profile"><PersonIcon />{tx('Profile')}</NavLink> : <NavLink to="/login"><PersonIcon />{tx('Log in')}</NavLink>}
    </nav>
  )
}

export function Navbar() {
  const { user, logout } = useAuth()
  const { unreadMessages, friendRequests } = useNotifications()
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const [q, setQ] = useState(params.get('q') || '')

  // keep the search box in sync with the URL on the search page
  const urlQ = location.pathname === '/' ? params.get('q') || '' : null
  useEffect(() => {
    if (urlQ !== null) setQ(urlQ)
  }, [urlQ])

  function submit(e) {
    e.preventDefault()
    const v = q.trim()
    navigate(v ? `/?q=${encodeURIComponent(v)}` : '/')
  }

  function doLogout() {
    logout()
    navigate('/')
  }

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Logo />
        <form className="nav-search" onSubmit={submit} role="search" noValidate>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={tx('Search titles')}
            aria-label={tx('Search titles')}
          />
          <button type="submit" aria-label={tx('Search')}>
            <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
              <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2.2" />
              <path d="M20 20l-3.5-3.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
          </button>
        </form>
        <nav className="nav-links" aria-label={tx('Main')}>
          <NavLink to="/" end>{tx('Browse')}</NavLink>
          <NavLink to="/lists">{tx('Lists')}</NavLink>
          <NavLink to="/communities">{tx('Communities')}</NavLink>
          {user && <NavLink to="/friends">{tx('Friends')}<Count n={friendRequests} label={tx('friend requests')} /></NavLink>}
          {user && <NavLink to="/messages">{tx('Messages')}<Count n={unreadMessages} label={tx('unread messages')} /></NavLink>}
          {user?.role === 'admin' && <NavLink to="/admin">{tx('Admin')}</NavLink>}
          {user ? (
            <>
              <Link to="/profile" className="nav-user">
                <Avatar name={user.username} version={user.avatarVersion} small />
                {user.username}
              </Link>
              <button className="btn btn-sm" onClick={doLogout}>{tx('Log out')}</button>
            </>
          ) : (
            <>
              <NavLink to="/register">{tx('Sign up')}</NavLink>
              <Link to="/login" className="btn btn-primary btn-sm">{tx('Log in')}</Link>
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
        <Link to="/">{tx('Browse')}</Link>
        <Link to="/lists">{tx('Lists')}</Link>
        <Link to="/communities">{tx('Communities')}</Link>
        <Link to="/cinemas">{tx('Cinemas')}</Link>
        {user ? <Link to="/profile">{tx('My Profile')}</Link> : <Link to="/login">{tx('Log in')}</Link>}
        {user?.role === 'admin' && <Link to="/admin">{tx('Admin')}</Link>}
        {!user && <Link to="/register">{tx('Sign up')}</Link>}
      </div>
      <LanguageSelect />
      <small>
        {tx('This product uses the TMDB API but is not endorsed or certified by TMDB.')}
        <br />{tx('© {0} Seenit', new Date().getFullYear())}
      </small>
    </footer>
  )
}
