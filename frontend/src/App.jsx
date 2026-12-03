import { useEffect } from 'react'
import { Link, Route, Routes, useLocation } from 'react-router-dom'
import { Footer, Navbar } from './components/Layout.jsx'
import Home from './pages/Home.jsx'
import { TitleEpisodes, TitleLayout, TitleOverview, TitleReview, TitleReviews } from './pages/TitlePages.jsx'
import { LoginPage, RegisterPage } from './pages/AuthPages.jsx'
import {
  ProfileLayout, ProfileOverview, ProfileProgress, ProfileReviews, ProfileWatchlist,
} from './pages/ProfilePages.jsx'
import {
  AdminGenres, AdminLayout, AdminLogs, AdminOverview, AdminPlatforms, AdminReviews, AdminTitles,
} from './pages/Admin.jsx'

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

function NotFound() {
  return (
    <div className="page narrow center-text">
      <h1>Page not found</h1>
      <p className="muted">The page you are looking for does not exist.</p>
      <Link to="/" className="btn btn-primary">Back to search</Link>
    </div>
  )
}

export default function App() {
  return (
    <div className="app">
      <ScrollToTop />
      <Navbar />
      <main className="main">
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

          <Route path="/profile" element={<ProfileLayout />}>
            <Route index element={<ProfileOverview />} />
            <Route path="reviews" element={<ProfileReviews />} />
            <Route path="watchlist" element={<ProfileWatchlist />} />
            <Route path="progress" element={<ProfileProgress />} />
          </Route>

          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminOverview />} />
            <Route path="titles" element={<AdminTitles />} />
            <Route path="genres" element={<AdminGenres />} />
            <Route path="platforms" element={<AdminPlatforms />} />
            <Route path="reviews" element={<AdminReviews />} />
            <Route path="logs" element={<AdminLogs />} />
          </Route>

          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Footer />
    </div>
  )
}
