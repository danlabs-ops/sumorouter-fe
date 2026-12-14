import { useSyncExternalStore } from 'react'
import type { LiveAnnouncement } from './api'

/**
 * Notification history, kept in this browser only. The server lists just the
 * notices a user has not dismissed, so every notice we see is copied here with
 * the time it was first seen; "cleared" ids are the ones the user has read.
 */
export interface HistoryEntry extends LiveAnnouncement {
  seen_at: string
}
interface Stored {
  entries: HistoryEntry[]
  cleared: string[]
}

const MAX_ENTRIES = 50
const EMPTY: Stored = { entries: [], cleared: [] }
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
      const p = JSON.parse(raw) as Partial<Stored>
      value = { entries: Array.isArray(p.entries) ? p.entries : [], cleared: Array.isArray(p.cleared) ? p.cleared : [] }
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
    /* storage full or blocked: the history just isn't kept */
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

/** Copies notices not seen before into the history, and refreshes the text of the ones we already have. */
export function recordSeen(userId: string | undefined, live: LiveAnnouncement[]) {
  if (!live.length) return
  const key = keyOf(userId)
  const cur = read(key)
  const byId = new Map(cur.entries.map((e) => [e.id, e]))
  let changed = false
  for (const a of live) {
    const old = byId.get(a.id)
    if (!old) {
      byId.set(a.id, { ...a, seen_at: new Date().toISOString() })
      changed = true
    } else if (old.title !== a.title || old.body !== a.body || old.severity !== a.severity) {
      byId.set(a.id, { ...a, seen_at: old.seen_at })
      changed = true
    }
  }
  if (!changed) return
  const entries = [...byId.values()].sort((a, b) => Date.parse(b.seen_at) - Date.parse(a.seen_at)).slice(0, MAX_ENTRIES)
  write(key, { entries, cleared: cur.cleared })
}

export function markCleared(userId: string | undefined, ids: string[]) {
  const key = keyOf(userId)
  const cur = read(key)
  const cleared = [...new Set([...cur.cleared, ...ids])]
  if (cleared.length !== cur.cleared.length) write(key, { entries: cur.entries, cleared })
}

/** Forgets the whole history kept in this browser (and what was marked read). */
export function clearHistory(userId: string | undefined) {
  write(keyOf(userId), EMPTY)
}

export function useNotificationStore(userId: string | undefined): Stored {
  const key = keyOf(userId)
  return useSyncExternalStore(subscribe, () => read(key))
}
