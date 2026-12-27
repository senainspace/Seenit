import { createContext, useCallback, useContext, useState } from 'react'
import { api } from './api.js'
import { useAuth } from './auth.jsx'
import { usePolling } from './hooks.js'

const NONE = { unreadMessages: 0, friendRequests: 0 }
const NotificationContext = createContext({ ...NONE, refresh: () => {} })

// Unread messages and friend requests, shown as badges in the navigation.
export function NotificationProvider({ children }) {
  const { user } = useAuth()
  const [counts, setCounts] = useState(NONE)
  const refresh = useCallback(() => {
    api('/notifications').then(setCounts).catch(() => {}) // a missed refresh is repeated 30 seconds later
  }, [])
  usePolling(refresh, 30000, !!user)

  const value = { ...(user ? counts : NONE), refresh }
  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useNotifications() {
  return useContext(NotificationContext)
}
