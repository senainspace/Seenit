import { useEffect, useLayoutEffect, useRef } from 'react'
import { Link, Route, Routes, useLocation, useNavigationType } from 'react-router-dom'
import { recordPage } from './trail.js'
import { BottomNav, Footer, Navbar } from './components/Layout.jsx'
import Home from './pages/Home.jsx'
import { TitleEpisodes, TitleLayout, TitleOverview, TitleReview, TitleReviews } from './pages/TitlePages.jsx'
import { LoginPage, RegisterPage } from './pages/AuthPages.jsx'
import {
  ProfileDiary, ProfileFilms, ProfileLayout, ProfileOverview, ProfileProgress, ProfileReviews, ProfileWatchlist,
} from './pages/ProfilePages.jsx'
import SettingsPage from './pages/SettingsPage.jsx'
import ImportPage from './pages/ImportPage.jsx'
import CinemasPage from './pages/CinemasPage.jsx'
import { ChatPage, FeedPage, FriendsPage, MessagesPage, UserPage } from './pages/SocialPages.jsx'
import { CommunitiesPage, CommunityPage, NewCommunityPage } from './pages/CommunityPages.jsx'
import { EditListPage, ListPage, ListsPage, NewListPage, ProfileLists } from './pages/ListPages.jsx'
import {
  AdminGenres, AdminLayout, AdminLogs, AdminOverview, AdminPlatforms, AdminReviews, AdminTitles, AdminUsers,
} from './pages/Admin.jsx'
import { tx } from './i18n.js'

const scrolled = new Map() // history entry -> how far it was scrolled

/** A new page starts at the top; Back returns to the place the visitor left. */
function PageMemory() {
  const { pathname, key } = useLocation()
  const type = useNavigationType()
  const last = useRef(null)

  useEffect(() => { window.history.scrollRestoration = 'manual' }, [])

  useLayoutEffect(() => {
    recordPage(pathname)
    const target = type === 'POP' ? scrolled.get(key) || 0 : 0
    const samePage = last.current === pathname && type !== 'POP' // only the filters changed
    last.current = pathname
    const remember = () => scrolled.set(key, window.scrollY)
    window.addEventListener('scroll', remember, { passive: true })
    if (!samePage) window.scrollTo(0, target)

    // the page grows while its data loads: keep trying for a moment, unless the visitor scrolls
    const page = new ResizeObserver(() => window.scrollTo(0, target))
    const stop = () => page.disconnect()
    const stopEvents = ['wheel', 'touchstart', 'pointerdown', 'keydown']
    if (target) page.observe(document.body)
    const timer = setTimeout(stop, 3000)
    stopEvents.forEach((name) => window.addEventListener(name, stop, { passive: true }))
    return () => {
      window.removeEventListener('scroll', remember)
      stopEvents.forEach((name) => window.removeEventListener(name, stop))
      clearTimeout(timer)
      stop()
    }
  }, [pathname, key, type])
  return null
}

function NotFound() {
  return (
    <div className="page narrow center-text">
      <h1>{tx('Page not found')}</h1>
      <p className="muted">{tx('The page you are looking for does not exist.')}</p>
      <Link to="/" className="btn btn-primary">{tx('Browse titles')}</Link>
    </div>
  )
}

export default function App() {
  const { pathname } = useLocation()
  const isChat = /^\/messages\/./.test(pathname) // fills the screen; only the messages scroll
  return (
    <div className={`app ${isChat ? 'app-chat' : ''}`}>
      <a className="skip-link" href="#main">{tx('Skip to content')}</a>
      <PageMemory />
      <Navbar />
      <main className="main" id="main" tabIndex={-1}>
        <Routes>
          <Route path="/" element={<Home />} />

          <Route path="/title/:id" element={<TitleLayout />}>
            <Route index element={<TitleOverview />} />
            <Route path="review" element={<TitleReview />} />
            <Route path="reviews" element={<TitleReviews />} />
            <Route path="episodes" element={<TitleEpisodes />} />
          </Route>

          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/import" element={<ImportPage />} />
          <Route path="/cinemas" element={<CinemasPage />} />

          <Route path="/profile" element={<ProfileLayout />}>
            <Route index element={<ProfileOverview />} />
            <Route path="films" element={<ProfileFilms />} />
            <Route path="diary" element={<ProfileDiary />} />
            <Route path="reviews" element={<ProfileReviews />} />
            <Route path="watchlist" element={<ProfileWatchlist />} />
            <Route path="lists" element={<ProfileLists />} />
            <Route path="progress" element={<ProfileProgress />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>

          <Route path="/lists" element={<ListsPage />} />
          <Route path="/lists/new" element={<NewListPage />} />
          <Route path="/lists/:id" element={<ListPage />} />
          <Route path="/lists/:id/edit" element={<EditListPage />} />
          <Route path="/communities" element={<CommunitiesPage />} />
          <Route path="/communities/new" element={<NewCommunityPage />} />
          <Route path="/communities/:id" element={<CommunityPage />} />

          <Route path="/u/:username" element={<UserPage />} />
          <Route path="/friends" element={<FriendsPage />} />
          <Route path="/friends/feed" element={<FeedPage />} />
          <Route path="/messages" element={<MessagesPage />} />
          <Route path="/messages/:username" element={<ChatPage />} />

          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminOverview />} />
            <Route path="titles" element={<AdminTitles />} />
            <Route path="genres" element={<AdminGenres />} />
            <Route path="platforms" element={<AdminPlatforms />} />
            <Route path="reviews" element={<AdminReviews />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="logs" element={<AdminLogs />} />
          </Route>

          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      {!isChat && <Footer />}
      <BottomNav />
    </div>
  )
}
