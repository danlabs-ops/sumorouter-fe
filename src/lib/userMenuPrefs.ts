import { useSyncExternalStore } from 'react'

/**
 * Which entries the account popup (top right, under the avatar) shows. Kept in this browser only.
 * Settings, Language and Sign out can never be hidden, so the popup always has a way to the settings page,
 * to the language switch, and out.
 */
export const USER_MENU_ITEMS = [
  'name', 'email', 'balance', 'settings', 'account', 'topup', 'keys', 'usage', 'billing', 'packages', 'docs', 'support', 'appearance', 'language', 'redeem', 'signout',
] as const
export type UserMenuItem = (typeof USER_MENU_ITEMS)[number]
/**
 * Every entry except Sign out can be placed anywhere; Sign out is always last. The default order puts Language first and
 * Settings next, so with the default selection Settings sits right above Sign out.
 */
export const ORDER_ITEMS = [
  'language', 'settings', 'account', 'topup', 'keys', 'usage', 'billing', 'packages', 'docs', 'support', 'appearance', 'redeem',
] as const
export type OrderItem = (typeof ORDER_ITEMS)[number]
/** The entries that simply open a page. The others are controls (Appearance, Language) or an action (Redeem). */
export type LinkItem = Exclude<OrderItem, 'appearance' | 'language' | 'redeem'>

export const LOCKED_USER_ITEMS: ReadonlySet<UserMenuItem> = new Set<UserMenuItem>(['settings', 'language', 'signout'])

const KEY = 'sumorouter.usermenu.hidden'
const EMPTY: UserMenuItem[] = []
/**
 * What the popup shows until the user chooses otherwise: name, email, Settings, Language and Sign out.
 * Choosing "everything shown" is stored as an empty list, which is different from never having chosen.
 */
export const DEFAULT_HIDDEN_USER_ITEMS: readonly UserMenuItem[] = [
  'account', 'topup', 'keys', 'usage', 'billing', 'packages', 'docs', 'support', 'appearance', 'redeem', 'balance',
]
/**
 * Entries added after the first release of this list. A selection saved before they existed has never heard of them,
 * so they are treated as hidden for it too (saving again stamps the list with the current version).
 */
const ADDED_IN_V2: UserMenuItem[] = ['usage', 'billing', 'packages', 'docs', 'support', 'redeem']
const ADDED_IN_V3: UserMenuItem[] = ['balance'] // the balance line at the top of the popup
const VERSION = '3'
const VERSION_KEY = 'sumorouter.usermenu.hiddenV'
const DEFAULT_HIDDEN: UserMenuItem[] = [...DEFAULT_HIDDEN_USER_ITEMS]

/** True when `list` is exactly the default selection, whatever its order. */
export const isDefaultHidden = (list: readonly UserMenuItem[]) =>
  list.length === DEFAULT_HIDDEN_USER_ITEMS.length && DEFAULT_HIDDEN_USER_ITEMS.every((x) => list.includes(x))
const listeners = new Set<() => void>()
let cache: { raw: string | null; value: UserMenuItem[] } | null = null

function read(): UserMenuItem[] {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(KEY)
  } catch {
    return EMPTY
  }
  if (cache && cache.raw === raw) return cache.value
  let value = raw === null ? DEFAULT_HIDDEN : EMPTY
  if (raw) {
    try {
      const p = JSON.parse(raw)
      // Anything unknown, or locked, is ignored: stale or hand-edited data can't hide a required entry.
      if (Array.isArray(p)) value = p.filter((x): x is UserMenuItem => USER_MENU_ITEMS.includes(x) && !LOCKED_USER_ITEMS.has(x))
      const saved = localStorage.getItem(VERSION_KEY)
      // Each batch of later entries is hidden for a selection saved before that batch existed.
      if (saved !== '2' && saved !== VERSION) value = [...new Set([...value, ...ADDED_IN_V2])]
      if (saved !== VERSION) value = [...new Set([...value, ...ADDED_IN_V3])]
    } catch {
      value = EMPTY
    }
  }
  cache = { raw, value }
  return value
}

function write(next: UserMenuItem[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
    localStorage.setItem(VERSION_KEY, VERSION)
  } catch {
    /* storage blocked: the choice just isn't kept */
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

export const useHiddenUserMenuItems = () => useSyncExternalStore(subscribe, read)

export function setUserMenuItemHidden(id: UserMenuItem, hidden: boolean) {
  if (LOCKED_USER_ITEMS.has(id)) return
  const cur = read()
  write(hidden ? [...new Set([...cur, id])] : cur.filter((x) => x !== id))
}

/** Hides or shows several entries in one go (the name and email at the top, say). Locked entries are left alone. */
export function setUserMenuItemsHidden(ids: UserMenuItem[], hidden: boolean) {
  const targets = ids.filter((id) => !LOCKED_USER_ITEMS.has(id))
  const cur = read()
  write(hidden ? [...new Set([...cur, ...targets])] : cur.filter((x) => !targets.includes(x)))
}

/**
 * What the account button shows beside the avatar (on a wide screen): the plain word "Account" (the default),
 * the name, or the email. It never goes blank: a name that isn't filled in falls back to the email.
 */
export type UserLabel = 'email' | 'name' | 'account'
const LABEL_KEY = 'sumorouter.usermenu.label'
const isLabel = (v: unknown): v is UserLabel => v === 'email' || v === 'name' || v === 'account'
const readLabel = (): UserLabel => {
  try {
    const v = localStorage.getItem(LABEL_KEY)
    return isLabel(v) ? v : 'account'
  } catch {
    return 'account'
  }
}

export const useUserLabel = () => useSyncExternalStore(subscribe, readLabel)

export function setUserLabel(v: UserLabel) {
  try {
    localStorage.setItem(LABEL_KEY, v)
  } catch {
    /* storage blocked: the choice just isn't kept */
  }
  listeners.forEach((l) => l())
}

const ORDER_KEY = 'sumorouter.usermenu.order'
const DEFAULT_ORDER: readonly OrderItem[] = ORDER_ITEMS
let orderCache: { raw: string | null; value: OrderItem[] } | null = null

function readOrder(): OrderItem[] {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(ORDER_KEY)
  } catch {
    return [...DEFAULT_ORDER]
  }
  if (orderCache && orderCache.raw === raw) return orderCache.value
  let value: OrderItem[] = [...DEFAULT_ORDER]
  if (raw) {
    try {
      const p = JSON.parse(raw)
      if (Array.isArray(p)) {
        const listed = p.filter((x): x is OrderItem => (ORDER_ITEMS as readonly string[]).includes(x))
        // Entries missing from stored data keep their default place at the end.
        value = [...new Set([...listed, ...DEFAULT_ORDER])]
      }
    } catch {
      /* keep the default */
    }
  }
  orderCache = { raw, value }
  return value
}

/** The entries (all but Sign out) in the user's order. An order saved before Appearance and Language could move keeps working: they follow the rest. */
export const useUserMenuOrder = () => useSyncExternalStore(subscribe, readOrder)

/**
 * Moves an entry one step up or down, skipping any entry `isShown` says isn't on offer for this account
 * (Support, say), so a click always changes what the list shows.
 */
export function moveUserMenuItem(id: OrderItem, dir: -1 | 1, isShown: (id: OrderItem) => boolean = () => true) {
  const cur = readOrder()
  const i = cur.indexOf(id)
  if (i < 0) return
  let j = i + dir
  while (j >= 0 && j < cur.length && !isShown(cur[j])) j += dir
  if (j < 0 || j >= cur.length) return
  const next = [...cur]
  ;[next[i], next[j]] = [next[j], next[i]]
  try {
    localStorage.setItem(ORDER_KEY, JSON.stringify(next))
  } catch {
    /* storage blocked: the order just isn't kept */
  }
  listeners.forEach((l) => l())
}

/**
 * Puts an entry (back) into the menu: it stops being hidden and takes the top place in the entries list,
 * right above the first entry that is showing now, so what was just added is the first thing in the list.
 */
export function addUserMenuItem(id: OrderItem, showingNow: readonly OrderItem[]) {
  const rest = readOrder().filter((x) => x !== id)
  const at = showingNow.filter((x) => x !== id).map((x) => rest.indexOf(x)).filter((i) => i >= 0)
  const first = at.length ? Math.min(...at) : 0
  const next = [...rest.slice(0, first), id, ...rest.slice(first)]
  try {
    localStorage.setItem(ORDER_KEY, JSON.stringify(next))
  } catch {
    /* storage blocked: the position just isn't kept */
  }
  write(read().filter((x) => x !== id)) // also announces the change
}

/**
 * Ready-made arrangements of the account popup. Each is a list of hidden entries and an order; Settings, Language and
 * Sign out are never hidden, whatever the list says.
 */
export type UserMenuPresetId = 'default' | 'compact' | 'developer'
const NOT_LOCKED = USER_MENU_ITEMS.filter((x) => !LOCKED_USER_ITEMS.has(x))
export const USER_MENU_PRESETS: Record<UserMenuPresetId, { hidden: UserMenuItem[]; order: OrderItem[] }> = {
  default: { hidden: [...DEFAULT_HIDDEN_USER_ITEMS], order: [...ORDER_ITEMS] },
  // The balance at the top, plus the three that always stay: Settings, Language and Sign out.
  compact: { hidden: NOT_LOCKED.filter((x) => x !== 'balance'), order: [...ORDER_ITEMS] },
  // Building against the API: API Keys, Usage and the docs first, name and email on top.
  developer: {
    hidden: ['balance', 'account', 'topup', 'billing', 'packages', 'support', 'appearance', 'redeem'],
    order: ['keys', 'usage', 'docs', 'language', 'settings', 'account', 'topup', 'billing', 'packages', 'support', 'appearance', 'redeem'],
  },
}

/** True when the popup is exactly this preset (the order of the hidden list doesn't matter). */
export function matchesUserMenuPreset(id: UserMenuPresetId, hidden: readonly UserMenuItem[], order: readonly OrderItem[]) {
  const p = USER_MENU_PRESETS[id]
  return p.hidden.length === hidden.length && p.hidden.every((x) => hidden.includes(x)) && p.order.join('|') === order.join('|')
}

/** Puts a preset in place; `resetUserMenuEntries` has the undo snapshot in the editor. */
export function applyUserMenuPreset(id: UserMenuPresetId) {
  const p = USER_MENU_PRESETS[id]
  try {
    localStorage.setItem(ORDER_KEY, JSON.stringify(p.order))
  } catch {
    /* storage blocked: the order just isn't kept */
  }
  write([...p.hidden]) // also announces the change
}

/** The account menu's stored state, exactly as it is, so that a reset can be undone. */
export type UserMenuSnapshot = { hidden: string | null; order: string | null; version: string | null }
export function snapshotUserMenu(): UserMenuSnapshot {
  try {
    return { hidden: localStorage.getItem(KEY), order: localStorage.getItem(ORDER_KEY), version: localStorage.getItem(VERSION_KEY) }
  } catch {
    return { hidden: null, order: null, version: null }
  }
}
export function restoreUserMenu(s: UserMenuSnapshot) {
  try {
    const put = (k: string, v: string | null) => (v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v))
    put(KEY, s.hidden)
    put(ORDER_KEY, s.order)
    put(VERSION_KEY, s.version)
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l())
}

/** Entries back to the defaults: the default selection shown, in the original order. The button text is a separate setting. */
export function resetUserMenuEntries() {
  try {
    localStorage.removeItem(ORDER_KEY)
    localStorage.removeItem(KEY)
    localStorage.removeItem(VERSION_KEY)
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l())
}

/** Everything back to the defaults: entries and order, and "Account" on the button. */
export function resetUserMenu() {
  try {
    localStorage.removeItem(LABEL_KEY)
  } catch {
    /* ignore */
  }
  resetUserMenuEntries()
}
