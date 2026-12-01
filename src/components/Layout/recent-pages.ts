import { useEffect } from 'react'

const RECENT_KEY = 'pg_admin_recent_pages'
/** One more than the palette shows: the page the admin is on is left out there. */
const RECENT_MAX = 6

/** Menu paths the admin opened, newest first. Menus they lost access to are dropped by the caller. */
export function readRecentPages(): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
    return Array.isArray(stored) ? stored.filter((path): path is string => typeof path === 'string') : []
  } catch {
    return []
  }
}

/** Remembers each menu page as it is opened, from the sidebar, the palette or a link. */
export function useTrackRecentPage(path: string | undefined) {
  useEffect(() => {
    if (!path) return
    try {
      const next = [path, ...readRecentPages().filter((p) => p !== path)].slice(0, RECENT_MAX)
      localStorage.setItem(RECENT_KEY, JSON.stringify(next))
    } catch {
      /* ignore */
    }
  }, [path])
}
