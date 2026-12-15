import { useSyncExternalStore } from 'react'

/**
 * The cards on Home and how the user has arranged them: which show, in what order, and how wide each one is.
 * Kept in this browser only.
 */
export const HOME_CARDS = ['setup', 'balance', 'requests', 'keys', 'usage', 'activity', 'api', 'offers', 'free', 'packages'] as const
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
  free: ['md', 'lg'],
  packages: ['md', 'lg'],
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
  free: 'md',
  packages: 'md',
}

/**
 * Free tokens and packages are one card (`offers`) or two (`free`, `packages`), by the user's choice.
 * Whether a card takes part in the current mode:
 */
export const cardInMode = (split: boolean, id: HomeCard) => (id === 'offers' ? !split : id === 'free' || id === 'packages' ? split : true)

export interface HomeLayout {
  /** Free tokens and packages as two cards instead of one. */
  offersSplit: boolean
  /** The welcome card at the top of Home (greeting, date); its buttons stay in a slim row when it is hidden. */
  welcomeHidden: boolean
  hidden: HomeCard[]
  order: HomeCard[]
  sizes: Partial<Record<HomeCard, CardSize>>
}

const KEY = 'sumorouter.home.layout'
const DEFAULT: HomeLayout = { offersSplit: false, welcomeHidden: false, hidden: [], order: [...HOME_CARDS], sizes: {} }
const listeners = new Set<() => void>()
let cache: { raw: string | null; value: HomeLayout } | null = null

const isCard = (x: unknown): x is HomeCard => (HOME_CARDS as readonly string[]).includes(x as string)

function withMissingCards(listed: HomeCard[]): HomeCard[] {
  const order = [...new Set(listed)]
  HOME_CARDS.forEach((id, i) => {
    if (order.includes(id)) return
    const prev = i > 0 ? order.indexOf(HOME_CARDS[i - 1]) : -1
    order.splice(prev + 1, 0, id)
  })
  return order
}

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
        offersSplit: p.offersSplit === true,
        welcomeHidden: p.welcomeHidden === true,
        hidden: Array.isArray(p.hidden) ? [...new Set(p.hidden.filter(isCard))] : [],
        // Cards missing from stored data (added later) go right after the card that precedes them by default.
        order: withMissingCards(listed),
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

export function setWelcomeHidden(hidden: boolean) {
  write({ ...read(), welcomeHidden: hidden })
}

export function setCardHidden(id: HomeCard, hidden: boolean) {
  const l = read()
  write({ ...l, hidden: hidden ? [...new Set([...l.hidden, id])] : l.hidden.filter((x) => x !== id) })
}

/** Moves a card one step up or down (earlier or later on the page), past any cards the current mode doesn't show. */
export function moveCard(id: HomeCard, dir: -1 | 1) {
  const l = read()
  const order = [...l.order]
  const i = order.indexOf(id)
  let j = i + dir
  while (j >= 0 && j < order.length && !cardInMode(l.offersSplit, order[j])) j += dir
  if (i < 0 || j < 0 || j >= order.length) return
  ;[order[i], order[j]] = [order[j], order[i]]
  write({ ...l, order })
}

/** Switches between one Free tokens & packages card and two separate ones; the new ones take the old one's place. */
export function setOffersSplit(split: boolean) {
  const l = read()
  if (split === l.offersSplit) return
  if (split) {
    const rest: HomeCard[] = l.order.filter((x) => x !== 'free' && x !== 'packages')
    rest.splice(rest.indexOf('offers') + 1, 0, 'free', 'packages')
    const off = l.hidden.includes('offers')
    const hidden: HomeCard[] = l.hidden.filter((x) => x !== 'free' && x !== 'packages')
    write({ ...l, offersSplit: true, order: rest, hidden: off ? [...hidden, 'free', 'packages'] : hidden })
  } else {
    const bothOff = l.hidden.includes('free') && l.hidden.includes('packages')
    const hidden: HomeCard[] = l.hidden.filter((x) => x !== 'offers')
    write({ ...l, offersSplit: false, hidden: bothOff ? [...hidden, 'offers'] : hidden })
  }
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

/** Ready-made arrangements of Home. Each one is a whole layout, so choosing it replaces the current arrangement. */
export type HomePresetId = 'default' | 'compact' | 'developer'
export const HOME_PRESETS: Record<HomePresetId, HomeLayout> = {
  default: DEFAULT,
  // No welcome card; the 7-day usage chart across the full width; free tokens and packages as two cards; no activity or API sample.
  compact: { ...DEFAULT, welcomeHidden: true, offersSplit: true, hidden: ['activity', 'api'], sizes: { usage: 'lg' } },
  // Building against the API: the sample first, then Keys, Requests and Balance side by side in one row; no packages card.
  developer: {
    ...DEFAULT,
    hidden: ['offers'],
    order: ['setup', 'api', 'keys', 'requests', 'balance', 'usage', 'activity', 'offers', 'free', 'packages'],
  },
}

/** True when `l` is exactly this preset. Cards the current mode doesn't show (the merged or the split offers) don't count. */
export function matchesHomePreset(id: HomePresetId, l: HomeLayout): boolean {
  const p = HOME_PRESETS[id]
  const shown = (x: HomeLayout) => x.hidden.filter((c) => cardInMode(x.offersSplit, c))
  const a = shown(l)
  const b = shown(p)
  return (
    l.offersSplit === p.offersSplit &&
    l.welcomeHidden === p.welcomeHidden &&
    a.length === b.length &&
    a.every((c) => b.includes(c)) &&
    l.order.join('|') === p.order.join('|') &&
    JSON.stringify(Object.entries(l.sizes).sort()) === JSON.stringify(Object.entries(p.sizes).sort())
  )
}

export const isDefaultLayout = (l: HomeLayout) =>
  !l.offersSplit && !l.welcomeHidden && l.hidden.length === 0 && l.order.every((id, i) => id === HOME_CARDS[i]) && Object.keys(l.sizes).length === 0
