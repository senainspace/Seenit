import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { api, clearSession, getStoredUser, storeSession, storeToken, storeUser } from './api.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(getStoredUser)

  useEffect(() => {
    const onLogout = () => setUser(null)
    window.addEventListener('seenit-logout', onLogout)
    return () => window.removeEventListener('seenit-logout', onLogout)
  }, [])

  async function login(username, password) {
    const res = await api('/login', { method: 'POST', body: { username, password } })
    storeSession(res.token, res.user)
    setUser(res.user)
    return res.user
  }

  // keeps the picture in the menu the same as in the profile
  const updateAvatar = useCallback((version) => {
    setUser((old) => {
      if (!old || (old.avatarVersion ?? null) === version) return old
      const next = { ...old, avatarVersion: version }
      storeUser(next)
      return next
    })
  }, [])

  function logout() {
    clearSession()
    setUser(null)
  }

  return <AuthContext.Provider value={{ user, login, logout, updateToken: storeToken, updateAvatar }}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  return useContext(AuthContext)
}
