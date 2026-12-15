import { useSyncExternalStore } from 'react'

/**
 * The menus pinned as tiles in Home's Shortcuts panel, by page path, in the user's order. Kept in this browser only.
 * `null` means the user never chose, so the panel shows the first few menus of the sidebar.
 */
const KEY = 'sumorouter.home.shortcuts.favs'
/**
 * The panel is one row of tiles, the "All menus" tile included: at most 8 and at least 4 in all, so 7 favourites at most
 * and 3 at least. Until the user chooses, it shows the sidebar's first 7.
 */
export const MAX_FAVOURITES = 7
export const MIN_FAVOURITES = 3
export const DEFAULT_FAVOURITES = MAX_FAVOURITES

const listeners = new Set<() => void>()
let cache: { raw: string | null; value: string[] | null } | null = null

function read(): string[] | null {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(KEY)
  } catch {
    return null
  }
  if (cache && cache.raw === raw) return cache.value
  let value: string[] | null = null
  if (raw) {
    try {
      const p = JSON.parse(raw)
      if (Array.isArray(p)) value = [...new Set(p.filter((x): x is string => typeof x === 'string'))]
    } catch {
      value = null
    }
  }
  cache = { raw, value }
  return value
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  window.addEventListener('storage', l) // another tab changed it
  return () => {
    listeners.delete(l)
    window.removeEventListener('storage', l)
  }
}

export const useShortcutFavourites = () => useSyncExternalStore(subscribe, read)
/** The saved list as it is now (for an undo), `null` when the user never chose. */
export const getShortcutFavourites = (): string[] | null => read()

export function setShortcutFavourites(paths: string[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(paths))
  } catch {
    /* storage blocked: the choice just isn't kept */
  }
  listeners.forEach((l) => l())
}

export function resetShortcutFavourites() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l())
}

/**
 * The favourites to show: the user's own list (pages that no longer exist are skipped), else the first few menus.
 * Kept within the limits: a list that has grown too long is cut, and one that has shrunk (a page went away) is topped up
 * with the sidebar's first menus.
 */
export function pickFavourites<T extends { to: string }>(all: readonly T[], saved: readonly string[] | null): T[] {
  if (saved === null) return all.slice(0, DEFAULT_FAVOURITES)
  const list = saved.map((p) => all.find((e) => e.to === p)).filter((e): e is T => !!e).slice(0, MAX_FAVOURITES)
  for (const e of all) {
    if (list.length >= MIN_FAVOURITES) break
    if (!list.includes(e)) list.push(e)
  }
  return list
}
