import { useSyncExternalStore } from 'react'

/**
 * The cards on Home and how the user has arranged them: which show, in what order, and how wide each one is.
 * Kept in this browser only.
 */
export const HOME_CARDS = ['setup', 'balance', 'requests', 'keys', 'usage', 'activity', 'api', 'offers'] as const
export type HomeCard = (typeof HOME_CARDS)[number]

/** A third of the row, half of it, or all of it. */
export type CardSize = 'sm' | 'md' | 'lg'

/**
 * The widths each card may take. Two at most, and one where the card needs the room (the getting-started checklist),
 * so a card is never squeezed into a size it can't show its content in.
 */
export const CARD_SIZES: Record<HomeCard, readonly CardSize[]> = {
  setup: ['lg'],
  balance: ['sm', 'md'],
  requests: ['sm', 'md'],
  keys: ['sm', 'md'],
  usage: ['md', 'lg'],
  activity: ['md', 'lg'],
  api: ['md', 'lg'],
  offers: ['md', 'lg'],
}

export const DEFAULT_SIZE: Record<HomeCard, CardSize> = {
  setup: 'lg',
  balance: 'sm',
  requests: 'sm',
  keys: 'sm',
  usage: 'md',
  activity: 'md',
  api: 'lg',
  offers: 'lg',
}

export interface HomeLayout {
  hidden: HomeCard[]
  order: HomeCard[]
  sizes: Partial<Record<HomeCard, CardSize>>
}

const KEY = 'sumorouter.home.layout'
const DEFAULT: HomeLayout = { hidden: [], order: [...HOME_CARDS], sizes: {} }
const listeners = new Set<() => void>()
let cache: { raw: string | null; value: HomeLayout } | null = null

const isCard = (x: unknown): x is HomeCard => (HOME_CARDS as readonly string[]).includes(x as string)

function read(): HomeLayout {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(KEY)
  } catch {
    return DEFAULT
  }
  if (cache && cache.raw === raw) return cache.value
  let value = DEFAULT
  if (raw) {
    try {
      const p = JSON.parse(raw) as Partial<HomeLayout>
      const listed = Array.isArray(p.order) ? p.order.filter(isCard) : []
      const sizes: HomeLayout['sizes'] = {}
      for (const id of HOME_CARDS) {
        const s = p.sizes?.[id]
        // A size the card can't take is ignored, so stale data can't break a card.
        if (s && CARD_SIZES[id].includes(s)) sizes[id] = s
      }
      value = {
        hidden: Array.isArray(p.hidden) ? [...new Set(p.hidden.filter(isCard))] : [],
        // Cards missing from stored data (added later) follow the rest in their default place.
        order: [...new Set([...listed, ...HOME_CARDS])],
        sizes,
      }
    } catch {
      value = DEFAULT
    }
  }
  cache = { raw, value }
  return value
}

function write(next: HomeLayout) {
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

export const useHomeLayout = () => useSyncExternalStore(subscribe, read)

export const sizeOf = (layout: HomeLayout, id: HomeCard): CardSize => layout.sizes[id] ?? DEFAULT_SIZE[id]

export function setCardHidden(id: HomeCard, hidden: boolean) {
  const l = read()
  write({ ...l, hidden: hidden ? [...new Set([...l.hidden, id])] : l.hidden.filter((x) => x !== id) })
}

/** Moves a card one step up or down (earlier or later on the page). */
export function moveCard(id: HomeCard, dir: -1 | 1) {
  const l = read()
  const i = l.order.indexOf(id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= l.order.length) return
  const order = [...l.order]
  ;[order[i], order[j]] = [order[j], order[i]]
  write({ ...l, order })
}

export function setCardSize(id: HomeCard, size: CardSize) {
  if (!CARD_SIZES[id].includes(size)) return
  const l = read()
  write({ ...l, sizes: { ...l.sizes, [id]: size } })
}

/** The current arrangement, and a way to put one back (for "undo" after a reset). */
export const getHomeLayout = (): HomeLayout => read()
export const setHomeLayout = (next: HomeLayout) => write(next)

export function resetHomeLayout() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l())
}

export const isDefaultLayout = (l: HomeLayout) =>
  l.hidden.length === 0 && l.order.every((id, i) => id === HOME_CARDS[i]) && Object.keys(l.sizes).length === 0
