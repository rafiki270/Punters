import { useSyncExternalStore } from 'react'

const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())
window.addEventListener('popstate', notify)

export function navigate(path: string, replace = false): void {
  if (path === location.pathname + location.search) return
  if (replace) history.replaceState(null, '', path)
  else history.pushState(null, '', path)
  notify()
  window.scrollTo(0, 0)
}

/** The current path, split: `/menu/se_123` gives ['menu', 'se_123']. */
export function usePath(): string[] {
  const path = useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => location.pathname,
  )
  return path.split('/').filter(Boolean)
}
