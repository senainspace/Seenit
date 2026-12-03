import { createContext, useContext, useEffect, useState } from 'react'
import { api, clearSession, getStoredUser, storeSession } from './api.js'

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

  function logout() {
    clearSession()
    setUser(null)
  }

  return <AuthContext.Provider value={{ user, login, logout }}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  return useContext(AuthContext)
}
