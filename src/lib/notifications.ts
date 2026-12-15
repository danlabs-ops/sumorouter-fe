import { useSyncExternalStore } from 'react'

/**
 * Which notices this browser has marked as read: just their ids, nothing else.
 * The notices themselves always come from the server, and an id whose notice is
 * gone is simply never looked up, so stale ids are harmless.
 */
interface Stored {
  cleared: string[]
}

/** Newest ids win; keeps the list from growing without end. */
const MAX_IDS = 200
const EMPTY: Stored = { cleared: [] }
const listeners = new Set<() => void>()
const keyOf = (userId: string | undefined) => `sumorouter.notifications.${userId ?? 'anon'}`

// useSyncExternalStore needs the same object back until the data really changes.
const cache = new Map<string, { raw: string | null; value: Stored }>()

function read(key: string): Stored {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(key)
  } catch {
    return EMPTY
  }
  const hit = cache.get(key)
  if (hit && hit.raw === raw) return hit.value
  let value = EMPTY
  if (raw) {
    try {
      const p = JSON.parse(raw) as { cleared?: unknown }
      // Older versions also kept the notices' text here ("entries"); that part is ignored.
      value = { cleared: Array.isArray(p?.cleared) ? p.cleared.filter((x): x is string => typeof x === 'string') : [] }
    } catch {
      value = EMPTY
    }
  }
  cache.set(key, { raw, value })
  return value
}

function write(key: string, next: Stored) {
  try {
    localStorage.setItem(key, JSON.stringify(next))
  } catch {
    /* storage full or blocked: the read marks just aren't kept */
  }
  listeners.forEach((l) => l())
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  window.addEventListener('storage', l) // another tab changed it
  return () => {
    listeners.delete(l)
    window.removeEventListener('storage', l)
  }
}

export function markCleared(userId: string | undefined, ids: string[]) {
  const key = keyOf(userId)
  const cur = read(key)
  const cleared = [...new Set([...cur.cleared, ...ids])].slice(-MAX_IDS)
  if (cleared.length !== cur.cleared.length || cleared.some((id, i) => id !== cur.cleared[i])) write(key, { cleared })
}

/** Removes the notice text an older version stored here, keeping only the read marks. Does nothing otherwise. */
export function dropLegacyHistory(userId: string | undefined) {
  const key = keyOf(userId)
  try {
    const raw = localStorage.getItem(key)
    if (raw && raw.includes('"entries"')) write(key, { cleared: read(key).cleared })
  } catch {
    /* storage blocked */
  }
}

export function useNotificationStore(userId: string | undefined): Stored {
  const key = keyOf(userId)
  return useSyncExternalStore(subscribe, () => read(key))
}
