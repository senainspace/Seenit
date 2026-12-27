// The pages opened in this tab, by their place in the browser history. React Router keeps that place in history.state.idx.

const KEY = 'seenit_trail'
const isAuthPage = (path) => path === '/login' || path === '/register'

/** How many entries to go back to reach another page; 0 when there is none. Log-in pages are skipped. */
export function stepsBack(trail, index) {
  for (let i = index - 1; i >= 0; i--) {
    if (trail[i] && trail[i] !== trail[index] && !isAuthPage(trail[i])) return index - i
  }
  return 0
}

const read = () => JSON.parse(sessionStorage.getItem(KEY) || '[]')
const place = () => window.history.state?.idx ?? 0

export function recordPage(pathname) {
  const trail = read()
  trail[place()] = pathname
  sessionStorage.setItem(KEY, JSON.stringify(trail.slice(0, place() + 1)))
}

/** Goes to the page before this one, or to `fallback` when the visit started here. */
export function goBack(navigate, fallback) {
  const steps = stepsBack(read(), place())
  if (steps) navigate(-steps)
  else navigate(fallback, { replace: true })
}
