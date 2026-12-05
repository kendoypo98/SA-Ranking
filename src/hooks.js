import { useEffect, useState, useSyncExternalStore } from 'react'
import { getAuth, subscribeAuth } from './auth.js'

export const useAuth = () => useSyncExternalStore(subscribeAuth, getAuth)

// Hash routing within a page. Only the known route names passed in are ever accepted.
export function useRoute(routes, fallback) {
  const read = () => (routes.includes(location.hash.slice(1)) ? location.hash.slice(1) : fallback)
  const [route, setRoute] = useState(read)
  useEffect(() => {
    const on = () => {
      setRoute(read())
      window.scrollTo({ top: 0 })
    }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return route
}
