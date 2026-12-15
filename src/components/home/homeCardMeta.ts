import {
  ChartBarIcon,
  ChartLineUpIcon,
  ClockCounterClockwiseIcon,
  GiftIcon,
  KeyIcon,
  PackageIcon,
  PlugsConnectedIcon,
  RocketLaunchIcon,
  WalletIcon,
  type Icon,
} from '@phosphor-icons/react'
import type { MessageKey } from '../../i18n'
import type { CardSize, HomeCard } from '../../lib/homeLayout'

/** How each Home card is named in the editor, and the icon beside it. */
export const HOME_CARD_META: Record<HomeCard, { label: MessageKey; icon: Icon }> = {
  setup: { label: 'home.cards.setup', icon: RocketLaunchIcon },
  balance: { label: 'home.cards.balance', icon: WalletIcon },
  requests: { label: 'home.cards.requests', icon: ChartLineUpIcon },
  keys: { label: 'home.cards.keys', icon: KeyIcon },
  usage: { label: 'home.cards.usage', icon: ChartBarIcon },
  activity: { label: 'home.cards.activity', icon: ClockCounterClockwiseIcon },
  api: { label: 'home.cards.api', icon: PlugsConnectedIcon },
  offers: { label: 'home.cards.offers', icon: GiftIcon },
  free: { label: 'home.cards.free', icon: GiftIcon },
  packages: { label: 'home.cards.packages', icon: PackageIcon },
}

export const SIZE_LABEL: Record<CardSize, MessageKey> = { sm: 'home.size.sm', md: 'home.size.md', lg: 'home.size.lg' }

/** Grid spans: on a phone a small card is half the row and the others are the whole row; from `md` up the grid has six columns. */
export const SIZE_SPAN: Record<CardSize, string> = {
  sm: 'col-span-1 md:col-span-2',
  md: 'col-span-2 md:col-span-3',
  lg: 'col-span-2 md:col-span-6',
}
