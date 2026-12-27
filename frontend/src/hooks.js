import { useEffect } from 'react'
import { tx } from './i18n.js'

// Sets the browser tab title of a page.
export function usePageTitle(title) {
  useEffect(() => {
    document.title = title ? tx('{0} · Seenit', title) : tx('Seenit – track movies & series')
  }, [title])
}

// Runs callback now and then every ms, but only while the page is visible (saves battery and server work).
export function usePolling(callback, ms, enabled = true) {
  useEffect(() => {
    if (!enabled) return undefined
    const run = () => {
      if (document.visibilityState === 'visible') callback()
    }
    run()
    const timer = setInterval(run, ms)
    document.addEventListener('visibilitychange', run)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', run)
    }
  }, [callback, ms, enabled])
}
