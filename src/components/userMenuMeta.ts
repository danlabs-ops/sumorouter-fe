import {
  BookOpenTextIcon,
  ChartLineUpIcon,
  CreditCardIcon,
  EnvelopeSimpleIcon,
  GearSixIcon,
  KeyIcon,
  LifebuoyIcon,
  PackageIcon,
  SignOutIcon,
  SlidersHorizontalIcon,
  TicketIcon,
  TranslateIcon,
  UserCircleIcon,
  UserIcon,
  WalletIcon,
  type Icon,
} from '@phosphor-icons/react'
import type { MessageKey } from '../i18n'
import type { LinkItem, UserMenuItem } from '../lib/userMenuPrefs'

/** The account popup's link entries: where each goes, how it is named, which icon it carries. */
export const USER_LINKS: Record<LinkItem, { to: string; label: MessageKey; icon: Icon }> = {
  settings: { to: '/preferences', label: 'nav.preferences', icon: GearSixIcon },
  account: { to: '/settings', label: 'settings.title', icon: UserCircleIcon },
  topup: { to: '/billing', label: 'user.topUp', icon: WalletIcon },
  keys: { to: '/keys', label: 'nav.apiKeys', icon: KeyIcon },
  usage: { to: '/usage', label: 'nav.usage', icon: ChartLineUpIcon },
  billing: { to: '/billing', label: 'nav.billing', icon: CreditCardIcon },
  packages: { to: '/packages', label: 'nav.packages', icon: PackageIcon },
  docs: { to: '/docs', label: 'nav.apiDocs', icon: BookOpenTextIcon },
  support: { to: '/support', label: 'nav.support', icon: LifebuoyIcon },
}

/** The popup's fixed entries, below the links: their position never changes. */
export const USER_FIXED: Record<Exclude<UserMenuItem, LinkItem>, { label: MessageKey; icon: Icon }> = {
  name: { label: 'pref.labelName', icon: UserIcon },
  email: { label: 'pref.labelEmail', icon: EnvelopeSimpleIcon },
  balance: { label: 'home.stat.balance', icon: WalletIcon },
  appearance: { label: 'prefs.title', icon: SlidersHorizontalIcon },
  language: { label: 'header.language', icon: TranslateIcon },
  redeem: { label: 'user.redeem', icon: TicketIcon },
  signout: { label: 'user.signOut', icon: SignOutIcon },
}
