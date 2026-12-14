import { useSyncExternalStore } from 'react'

/**
 * The user's own arrangement of the sidebar, kept in this browser only:
 * which sections and pages are hidden, and the order of pages inside a section.
 * Sections can be reordered too (the unnamed top one, Home, always stays first); pages stay in the section they belong to.
 */
export interface MenuPrefs {
  hiddenGroups: string[]
  hiddenItems: string[]
  /** Section keys in the user's order. Sections not listed keep their default place after the listed ones. */
  groupOrder: string[]
  /** Section key → page paths in the user's order. Pages not listed keep their default place after the listed ones. */
  order: Record<string, string[]>
}

const KEY = 'sumorouter.menu.prefs'
const EMPTY: MenuPrefs = { hiddenGroups: [], hiddenItems: [], groupOrder: [], order: {} }
/** Pages that can't be hidden, so there is always a way back into the app. */
export const LOCKED_ITEMS: ReadonlySet<string> = new Set(['/home'])

/**
 * At least one of these must stay visible in the sidebar (hiding the page, or the section it sits in, both count),
 * so the sidebar never shrinks to just Home.
 */
export const REQUIRED_ANY: readonly string[] = ['/keys', '/models', '/usage', '/billing', '/preferences']

export const groupKey = (label: string | null) => label ?? 'top'
/** The unnamed top section (Home) can't be hidden either. */
export const isLockedGroup = (label: string | null) => label === null

const listeners = new Set<() => void>()
let cache: { raw: string | null; value: MenuPrefs } | null = null

function read(): MenuPrefs {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(KEY)
  } catch {
    return EMPTY
  }
  if (cache && cache.raw === raw) return cache.value
  let value = EMPTY
  if (raw) {
    try {
      const p = JSON.parse(raw) as Partial<MenuPrefs>
      value = {
        hiddenGroups: Array.isArray(p.hiddenGroups) ? p.hiddenGroups : [],
        hiddenItems: Array.isArray(p.hiddenItems) ? p.hiddenItems : [],
        groupOrder: Array.isArray(p.groupOrder) ? p.groupOrder : [],
        order: p.order && typeof p.order === 'object' ? p.order : {},
      }
    } catch {
      value = EMPTY
    }
  }
  cache = { raw, value }
  return value
}

function write(next: MenuPrefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* storage blocked: the arrangement just isn't kept */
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

export const useMenuPrefs = () => useSyncExternalStore(subscribe, read)

const toggle = (list: string[], v: string, on: boolean) => (on ? [...new Set([...list, v])] : list.filter((x) => x !== v))

/** The required pages that would still show under `prefs`. */
function visibleRequired(groups: Group<{ to: string }>[], prefs: MenuPrefs): string[] {
  const out: string[] = []
  for (const g of groups) {
    if (!isLockedGroup(g.label) && prefs.hiddenGroups.includes(groupKey(g.label))) continue
    for (const i of g.items) if (REQUIRED_ANY.includes(i.to) && !prefs.hiddenItems.includes(i.to)) out.push(i.to)
  }
  return out
}

/** True when `prefs` still leaves a required page showing (or when this account has none of them to keep). */
export function keepsRequired(groups: Group<{ to: string }>[], prefs: MenuPrefs): boolean {
  const present = groups.some((g) => g.items.some((i) => REQUIRED_ANY.includes(i.to)))
  return !present || visibleRequired(groups, prefs).length > 0
}

/** `groups` is what this account can reach; when given, a change that would hide the last required page is refused. */
export function setGroupHidden(key: string, hidden: boolean, groups?: Group<{ to: string }>[]) {
  const p = read()
  const next = { ...p, hiddenGroups: toggle(p.hiddenGroups, key, hidden) }
  if (hidden && groups && !keepsRequired(groups, next)) return
  write(next)
}

export function setItemHidden(to: string, hidden: boolean, groups?: Group<{ to: string }>[]) {
  if (LOCKED_ITEMS.has(to)) return
  const p = read()
  const next = { ...p, hiddenItems: toggle(p.hiddenItems, to, hidden) }
  if (hidden && groups && !keepsRequired(groups, next)) return
  write(next)
}

/** Moves one page a step up or down inside its section. `current` is the section's pages in their present order. */
export function moveItem(key: string, current: string[], to: string, dir: -1 | 1) {
  const i = current.indexOf(to)
  const j = i + dir
  if (i < 0 || j < 0 || j >= current.length) return
  const next = [...current]
  ;[next[i], next[j]] = [next[j], next[i]]
  const p = read()
  write({ ...p, order: { ...p.order, [key]: next } })
}

/** Moves a section one step up or down. `current` is the movable sections' keys (Home excluded) in their present order. */
export function moveGroup(current: string[], key: string, dir: -1 | 1) {
  const i = current.indexOf(key)
  const j = i + dir
  if (i < 0 || j < 0 || j >= current.length) return
  const next = [...current]
  ;[next[i], next[j]] = [next[j], next[i]]
  write({ ...read(), groupOrder: next })
}

export const resetMenuPrefs = () => write(EMPTY)

/** The current arrangement, and a way to put one back (for "undo" after a preset or a reset). */
export const getMenuPrefs = (): MenuPrefs => read()
export const setMenuPrefs = (next: MenuPrefs) => write(next)

/**
 * Ready-made arrangements. Each keeps at least one of the required pages showing, and none touches Home.
 * They are written in terms of the section and page keys the sidebar uses.
 */
export type MenuPresetId = 'default' | 'compact' | 'developer'
export const MENU_PRESETS: Record<MenuPresetId, MenuPrefs> = {
  default: EMPTY,
  // Only what is used most: Playground, API Keys, Models, Usage, Billing and Settings.
  compact: {
    hiddenGroups: ['nav.guide'],
    hiddenItems: ['/packages', '/free-tokens', '/affiliate', '/support'],
    groupOrder: [],
    order: {},
  },
  // Building against the API: Build first, then the guides, with the docs ahead of the rest.
  developer: {
    hiddenGroups: [],
    hiddenItems: ['/packages', '/free-tokens', '/affiliate'],
    groupOrder: ['nav.group.build', 'nav.guide', 'nav.balance', 'nav.group.manage'],
    order: { 'nav.guide': ['/docs', '/quickstart', '/integrations'] },
  },
}

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x))
const sameOrder = (a: Record<string, string[]>, b: Record<string, string[]>) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  return [...keys].every((k) => (a[k] ?? []).join('|') === (b[k] ?? []).join('|'))
}

/** True when `p` is exactly the arrangement of the preset (the order of the hidden lists doesn't matter). */
export function matchesPreset(id: MenuPresetId, p: MenuPrefs): boolean {
  const q = MENU_PRESETS[id]
  return sameSet(p.hiddenGroups, q.hiddenGroups) && sameSet(p.hiddenItems, q.hiddenItems) && p.groupOrder.join('|') === q.groupOrder.join('|') && sameOrder(p.order, q.order)
}

/**
 * Whether the sidebar carries the "Arrange menu" button. On by default; the only place to turn it off is the
 * settings page, which has its own "Arrange menu" button, so the arrangement can always be reached again.
 */
const BUTTON_KEY = 'sumorouter.menu.arrangeButton'
const readButton = () => {
  try {
    return localStorage.getItem(BUTTON_KEY) !== '0'
  } catch {
    return true
  }
}

export function setArrangeButtonVisible(visible: boolean) {
  try {
    localStorage.setItem(BUTTON_KEY, visible ? '1' : '0')
  } catch {
    /* storage blocked: the choice just isn't kept */
  }
  listeners.forEach((l) => l())
}

export const useArrangeButtonVisible = () => useSyncExternalStore(subscribe, readButton)

/**
 * Whether Home shows its "Shortcuts" panel (the sidebar's links as buttons) while the sidebar is hidden.
 * On by default. It can be hidden from the panel itself and switched back on in Settings.
 */
const SHORTCUTS_KEY = 'sumorouter.home.shortcuts'
const readShortcuts = () => {
  try {
    return localStorage.getItem(SHORTCUTS_KEY) !== '0'
  } catch {
    return true
  }
}

export function setShortcutsVisible(visible: boolean) {
  try {
    localStorage.setItem(SHORTCUTS_KEY, visible ? '1' : '0')
  } catch {
    /* storage blocked: the choice just isn't kept */
  }
  listeners.forEach((l) => l())
}

export const useShortcutsVisible = () => useSyncExternalStore(subscribe, readShortcuts)

export const hasMenuPrefs = (p: MenuPrefs) =>
  p.hiddenGroups.length > 0 || p.hiddenItems.length > 0 || p.groupOrder.length > 0 || Object.keys(p.order).length > 0

type Group<I> = { label: string | null; items: I[] }

/** Sections in the user's order (hidden ones included). The locked top section stays first. */
export function orderGroups<G extends { label: string | null }>(groups: G[], prefs: MenuPrefs): G[] {
  const top = groups.filter((g) => isLockedGroup(g.label))
  const at = (g: G) => {
    const i = prefs.groupOrder.indexOf(groupKey(g.label))
    return i < 0 ? Number.POSITIVE_INFINITY : i
  }
  const rest = groups
    .filter((g) => !isLockedGroup(g.label))
    .sort((a, b) => {
      const d = at(a) - at(b)
      return Number.isNaN(d) ? 0 : d
    })
  return [...top, ...rest]
}

/** A section's pages in the user's order (hidden ones included). */
export function orderItems<I extends { to: string }>(group: Group<I>, prefs: MenuPrefs): I[] {
  const order = prefs.order[groupKey(group.label)] ?? []
  const at = (to: string) => {
    const i = order.indexOf(to)
    return i < 0 ? Number.POSITIVE_INFINITY : i
  }
  // Unlisted pages compare equal, so they keep their default order (the sort is stable).
  return [...group.items].sort((a, b) => {
    const d = at(a.to) - at(b.to)
    return Number.isNaN(d) ? 0 : d
  })
}

/** What the sidebar actually shows: the user's order, minus hidden pages and hidden sections. */
export function applyMenuPrefs<I extends { to: string }, G extends Group<I>>(groups: G[], prefs: MenuPrefs): G[] {
  // Old or hand-edited data may hide every required page: show them again rather than leave only Home.
  if (!keepsRequired(groups, prefs)) {
    const withRequired = groups.filter((g) => g.items.some((i) => REQUIRED_ANY.includes(i.to))).map((g) => groupKey(g.label))
    prefs = {
      ...prefs,
      hiddenItems: prefs.hiddenItems.filter((to) => !REQUIRED_ANY.includes(to)),
      hiddenGroups: prefs.hiddenGroups.filter((k) => !withRequired.includes(k)),
    }
  }
  return orderGroups(groups, prefs)
    .filter((g) => isLockedGroup(g.label) || !prefs.hiddenGroups.includes(groupKey(g.label)))
    .map((g) => ({
      ...g,
      items: orderItems(g, prefs).filter((i) => LOCKED_ITEMS.has(i.to) || !prefs.hiddenItems.includes(i.to)),
    }))
    .filter((g) => g.items.length > 0)
}
