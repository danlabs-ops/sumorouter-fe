import { nameOf } from '../lib/displayName'
import { Breadcrumbs, Button, DropdownMenu, LinkButton, Loader, Sidebar, useSidebar } from '@cloudflare/kumo'
import {
  PuzzlePieceIcon,
  HandshakeIcon,
  GearSixIcon,
  HouseSimpleIcon,
  SidebarSimpleIcon,
  SlidersHorizontalIcon,
  SquaresFourIcon,
  ListBulletsIcon,
  LifebuoyIcon,
  MegaphoneIcon,
  PackageIcon,
  GiftIcon,
  CaretDownIcon,
  ChartLineUpIcon,
  ChatsCircleIcon,
  CpuIcon,
  BookOpenTextIcon,
  CreditCardIcon,
  KeyIcon,
  MoonIcon,
  RocketLaunchIcon,
  SignOutIcon,
  SunIcon,
  TranslateIcon,
  UserCircleIcon,
  WalletIcon,
} from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
import { Fragment, Suspense, createContext, useContext, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { LANGS, useI18n, type Lang, type MessageKey } from '../i18n'
import { api, billingConfigQuery } from '../lib/api'
import { useAuth } from '../lib/auth'
import { formatBalance, setCurrency } from '../lib/format'
import { supportQuery } from '../lib/support'
import { applyMenuPrefs, useArrangeButtonVisible, useMenuPrefs } from '../lib/menuPrefs'
import { useColorMode } from '../lib/theme'
import { useHiddenUserMenuItems, useUserLabel, useUserMenuOrder, type OrderItem } from '../lib/userMenuPrefs'
import { USER_FIXED, USER_LINKS } from './userMenuMeta'
import { useUserMenuAvailable } from '../lib/useUserMenuAvailable'
import { useMediaQuery } from '../lib/useMediaQuery'
import { NotificationBell } from './Announcements'
import { MenuEditorDialog } from './MenuEditor'
import { RedeemDialog } from './RedeemDialog'
import { PrefButton, PrefGroup } from './PrefControls'
import { Logo } from './ui'

export function ThemeToggle() {
  const { isDark, toggle } = useColorMode()
  const { t } = useI18n()
  return (
    <Button
      variant="ghost"
      shape="square"
      size="sm"
      icon={isDark ? <SunIcon /> : <MoonIcon />}
      aria-label={t(isDark ? 'header.lightMode' : 'header.darkMode')}
      title={t(isDark ? 'header.lightMode' : 'header.darkMode')}
      onClick={toggle}
    />
  )
}

export function LanguageMenu() {
  const { lang, setLang, t } = useI18n()
  return (
    <DropdownMenu>
      <DropdownMenu.Trigger
        render={
          <Button variant="ghost" size="sm" icon={<TranslateIcon />} aria-label={t('header.language')} title={t('header.language')}>
            <span className="font-medium uppercase">{lang}</span>
          </Button>
        }
      />
      <DropdownMenu.Content>
        {/* Base UI requires menu labels to live inside a group. */}
        <DropdownMenu.RadioGroup value={lang} onValueChange={(v: Lang) => setLang(v)}>
          <DropdownMenu.Label>{t('header.language')}</DropdownMenu.Label>
          {LANGS.map((l) => (
            <DropdownMenu.RadioItem key={l.value} value={l.value} closeOnClick>
              {l.label}
              <DropdownMenu.RadioItemIndicator />
            </DropdownMenu.RadioItem>
          ))}
        </DropdownMenu.RadioGroup>
      </DropdownMenu.Content>
    </DropdownMenu>
  )
}

/** A labelled row in the account menu holding a small segmented control. */
function PrefRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-6 px-2 py-1">
      <span className="text-sm text-kumo-subtle">{label}</span>
      <PrefGroup label={label}>{children}</PrefGroup>
    </div>
  )
}

function UserMenu() {
  const { sidebarStyle, setSidebarStyle, canStyleSidebar } = useSidebarStyle()
  const { me, logout } = useAuth()
  const { t, lang, setLang } = useI18n()
  const { isDark, toggle } = useColorMode()
  const navigate = useNavigate()
  // The display settings stay folded until asked for, and fold again whenever the menu closes.
  const [prefsOpen, setPrefsOpen] = useState(false)
  const [redeemOpen, setRedeemOpen] = useState(false)
  const available = useUserMenuAvailable()
  // Entries switched off in Settings. Settings, Language and Sign out are never in this list.
  const hiddenItems = useHiddenUserMenuItems()
  const userLabel = useUserLabel()
  const menuOrder = useUserMenuOrder()
  const shows = (id: string) => !(hiddenItems as string[]).includes(id)
  if (!me) return null
  const fullName = nameOf(me)
  const initial = (fullName || me.email).charAt(0).toUpperCase()
  // The text beside the avatar. A name that isn't filled in falls back to the email, so it is never empty.
  const buttonText = userLabel === 'account' ? t('user.account') : userLabel === 'name' ? fullName || me.email : me.email
  // Top of the popup. With no name on the account the email stands in for it, once: in the name's place when the email line is off, as the main line when it is on.
  const nameLine = shows('name') ? fullName || (shows('email') ? '' : me.email) : ''
  // Appearance and Language are controls; everything else is a link to a page.
  const isControl = (id: OrderItem) => id === 'appearance' || id === 'language'
  const entries = menuOrder.filter(shows).filter(available)
  const renderEntry = (id: OrderItem): ReactNode => {
    if (id === 'appearance') {
      return (
        <>
          {/* One entry that unfolds into one row per setting, two small buttons each. */}
          <DropdownMenu.Item icon={SlidersHorizontalIcon} closeOnClick={false} aria-expanded={prefsOpen} onClick={() => setPrefsOpen((o) => !o)}>
            <span className="flex w-full items-center justify-between gap-6">
              {t('prefs.title')}
              <CaretDownIcon className={`transition-transform ${prefsOpen ? 'rotate-180' : ''}`} />
            </span>
          </DropdownMenu.Item>
          {prefsOpen && (
            <DropdownMenu.Group>
              <PrefRow label={t('prefs.theme')}>
                <PrefButton active={!isDark} label={t('header.lightMode')} onClick={() => isDark && toggle()}><SunIcon size={15} /></PrefButton>
                <PrefButton active={isDark} label={t('header.darkMode')} onClick={() => !isDark && toggle()}><MoonIcon size={15} /></PrefButton>
              </PrefRow>
              {canStyleSidebar && (
                <PrefRow label={t('nav.sidebarStyle')}>
                  <PrefButton active={sidebarStyle === 'full'} label={t('nav.sidebarFull')} onClick={() => setSidebarStyle('full')}><ListBulletsIcon size={15} /></PrefButton>
                  <PrefButton active={sidebarStyle === 'icons'} label={t('nav.sidebarIcons')} onClick={() => setSidebarStyle('icons')}><SquaresFourIcon size={15} /></PrefButton>
                </PrefRow>
              )}
            </DropdownMenu.Group>
          )}
        </>
      )
    }
    if (id === 'language') {
      return (
        <DropdownMenu.Group>
          <PrefRow label={t('header.language')}>
            {LANGS.map((l) => (
              <PrefButton key={l.value} active={lang === l.value} label={l.label} onClick={() => setLang(l.value)}>
                <span className="uppercase">{l.value}</span>
              </PrefButton>
            ))}
          </PrefRow>
        </DropdownMenu.Group>
      )
    }
    if (id === 'redeem') {
      const m = USER_FIXED.redeem
      // The dialog lives outside the menu (below), so it survives the menu closing.
      return <DropdownMenu.Item icon={m.icon} onClick={() => setRedeemOpen(true)}>{t(m.label)}</DropdownMenu.Item>
    }
    const m = USER_LINKS[id]
    return <DropdownMenu.Item icon={m.icon} onClick={() => navigate(m.to)}>{t(m.label)}</DropdownMenu.Item>
  }
  return (
    <>
    <DropdownMenu onOpenChange={(open) => !open && setPrefsOpen(false)}>
      <DropdownMenu.Trigger
        render={
          <Button variant="ghost" size="sm" aria-label={t('user.account')}>
            <span className="grid size-6 place-items-center rounded-full bg-kumo-brand text-xs font-semibold text-white">{initial}</span>
            <span className="hidden max-w-40 truncate md:inline">{buttonText}</span>
            <CaretDownIcon className="hidden md:block" />
          </Button>
        }
      />
      {/* Right edges line up with the button whatever its text is, and the popup keeps 12px from the screen edge. */}
      <DropdownMenu.Content align="end" sideOffset={6} collisionPadding={12}>
        {/* The name and the email at the top: either, both or neither can be switched off; with neither there is no header. */}
        {(shows('name') || shows('email') || shows('balance')) && (
          <>
            <DropdownMenu.Group>
              {/* Kumo indents a label 32px when the menu has icons (to line up with the item text). These lines carry no icon, so they sit flush with the icon column instead. */}
              {(shows('name') || shows('email')) && (
                <DropdownMenu.Label className="pl-2!">
                  {nameLine && <span className="block">{nameLine}</span>}
                  {shows('email') && <span className={nameLine ? 'block font-normal text-kumo-subtle' : 'block'}>{me.email}</span>}
                </DropdownMenu.Label>
              )}
              {/* The same figure as the balance button beside the bell, and a way to the billing page. */}
              {shows('balance') && (
                <DropdownMenu.Item icon={WalletIcon} onClick={() => navigate('/billing')}>
                  <span className="flex w-full items-center justify-between gap-6">
                    {t('home.stat.balance')}
                    <span className="font-mono text-kumo-strong">{formatBalance(me.balance_nano)}</span>
                  </span>
                </DropdownMenu.Item>
              )}
            </DropdownMenu.Group>
            <DropdownMenu.Separator />
          </>
        )}
        {/* Entries in the user's order. A divider appears wherever a page link meets a control (Appearance, Language). */}
        {entries.map((id, i) => (
          <Fragment key={id}>
            {i > 0 && isControl(entries[i - 1]) !== isControl(id) && <DropdownMenu.Separator />}
            {renderEntry(id)}
          </Fragment>
        ))}
        <DropdownMenu.Separator />
        <DropdownMenu.Item
          icon={SignOutIcon}
          variant="danger"
          onClick={() => {
            logout()
            navigate('/login')
          }}
        >
          {t('user.signOut')}
        </DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu>
    {shows('redeem') && <RedeemDialog controlled={{ open: redeemOpen, onOpenChange: setRedeemOpen }} />}
    </>
  )
}

// ---------------- sign-in pages ----------------

/** Minimal shell for login, register and the OAuth callback: no marketing pages, just the form. */
/** Shown while a page's code loads (pages are split into their own chunks). */
function PageLoader() {
  return (
    <div className="grid min-h-[40vh] place-items-center">
      <Loader size="lg" />
    </div>
  )
}

export function AuthLayout() {
  return (
    <div className="flex min-h-dvh flex-col bg-kumo-recessed">
      <header className="flex h-[58px] items-center justify-end gap-1 px-4">
        <LanguageMenu />
        <ThemeToggle />
      </header>
      <main className="flex w-full flex-1 items-start justify-center px-4 pt-4 pb-16 sm:items-center sm:pt-0">
        <div className="w-full max-w-sm">
          <Suspense fallback={<PageLoader />}>
            <Outlet />
          </Suspense>
        </div>
      </main>
    </div>
  )
}

// ---------------- dashboard ----------------

interface NavItem {
  to: string
  label: MessageKey
  icon: ComponentType<{ className?: string }>
  /** Only while the affiliate program is on. */
  affiliate?: boolean
  /** Only while there is a Support page (contacts or tickets). */
  support?: boolean
  /** Only while support tickets are on. */
  tickets?: boolean
  /** Only while a free token package is active. */
  freeTokens?: boolean
  /** Reachable (and named in the breadcrumb) but not listed in the sidebar; the user menu links to it. */
  hidden?: boolean
  /** A collapsible entry: these are its pages (and `to` is unused). */
  children?: NavItem[]
}

/** The pages themselves, with collapsible entries opened up. */
const leaves = (items: NavItem[]): NavItem[] => items.flatMap((i) => i.children ?? [i])

/** Five sections, every page one click away: nothing is folded under another entry. */
const NAV: { label: MessageKey | null; items: NavItem[] }[] = [
  {
    label: null,
    items: [{ to: '/home', label: 'nav.home', icon: HouseSimpleIcon }],
  },
  {
    label: 'nav.guide',
    items: [
      { to: '/quickstart', label: 'nav.quickstart', icon: RocketLaunchIcon },
      { to: '/integrations', label: 'nav.integrations', icon: PuzzlePieceIcon },
      { to: '/docs', label: 'nav.apiDocs', icon: BookOpenTextIcon },
    ],
  },
  {
    label: 'nav.group.build',
    items: [
      { to: '/playground', label: 'nav.playground', icon: ChatsCircleIcon },
      { to: '/keys', label: 'nav.apiKeys', icon: KeyIcon },
      { to: '/models', label: 'nav.models', icon: CpuIcon },
    ],
  },
  {
    label: 'nav.balance',
    items: [
      { to: '/usage', label: 'nav.usage', icon: ChartLineUpIcon },
      { to: '/billing', label: 'nav.billing', icon: CreditCardIcon },
      { to: '/packages', label: 'nav.packages', icon: PackageIcon },
      { to: '/free-tokens', label: 'nav.freeQuota', icon: GiftIcon, freeTokens: true },
    ],
  },
  {
    label: 'nav.group.manage',
    items: [
      { to: '/announcements', label: 'nav.announcements', icon: MegaphoneIcon },
      { to: '/affiliate', label: 'nav.affiliate', icon: HandshakeIcon, affiliate: true },
      { to: '/support', label: 'nav.support', icon: LifebuoyIcon, support: true },
      { to: '/preferences', label: 'nav.preferences', icon: GearSixIcon },
      { to: '/settings', label: 'nav.account', icon: UserCircleIcon, hidden: true },
    ],
  },
]

const isActive = (pathname: string, to: string) => pathname === to || pathname.startsWith(`${to}/`)

/**
 * The desktop sidebar has three states: full, a narrow icon rail (Kumo's own toggle, bottom of the
 * sidebar), and hidden altogether. While hidden, the header carries the logo and the button to bring it back.
 */
const HIDDEN_KEY = 'sumorouter.sidebar.hidden'
type NavGroup = { label: MessageKey | null; items: NavItem[] }
/** How the visible sidebar looks: full, or a narrow icon rail. Chosen in the account menu. */
type SidebarStyle = 'full' | 'icons'
const STYLE_KEY = 'sumorouter.sidebar.style'
const SidebarHiddenCtx = createContext<{
  hidden: boolean
  setHidden: (v: boolean) => void
  style: SidebarStyle
  setStyle: (v: SidebarStyle) => void
  /** What the sidebar shows: `available` with the user's arrangement applied. */
  groups: NavGroup[]
  /** Everything this account can reach, whatever the user hid. The menu settings list these. */
  available: NavGroup[]
}>({
  hidden: false,
  setHidden: () => {},
  style: 'full',
  setStyle: () => {},
  groups: [],
  available: [],
})

/** For the settings page: how the sidebar looks and whether it shows, plus everything the menu arrangement lists. */
export function useSidebarSettings() {
  const { style, setStyle, hidden, setHidden, available } = useContext(SidebarHiddenCtx)
  const { isMobile } = useSidebar()
  return { style, setStyle, hidden, setHidden, available, isMobile }
}

/** For the account menu: the sidebar's look. Not offered on phones, where the sidebar is a sheet. */
function useSidebarStyle() {
  const { style, setStyle } = useContext(SidebarHiddenCtx)
  const { isMobile } = useSidebar()
  return { sidebarStyle: style, setSidebarStyle: setStyle, canStyleSidebar: !isMobile }
}

/**
 * For the home page: the sidebar's entries (already filtered to what this user can see), and whether the
 * sidebar is hidden on a desktop screen, in which case the page offers the same links as buttons.
 */
export function useSidebarMenu() {
  const { hidden, setHidden, groups } = useContext(SidebarHiddenCtx)
  const { isMobile } = useSidebar()
  return { shortcutsNeeded: hidden && !isMobile, showSidebar: () => setHidden(false), groups }
}

/** Logo shrinks to the mark when the desktop sidebar is collapsed to icons. */
function SidebarBrand() {
  const { state, isMobile } = useSidebar()
  const { setHidden } = useContext(SidebarHiddenCtx)
  const { t } = useI18n()
  const rail = state === 'collapsed' && !isMobile
  return (
    <div className="flex w-full items-center justify-between gap-2">
      <Link to="/home" className="flex items-center">
        <Logo compact={rail} />
      </Link>
      {/* In the icon rail there is no room beside the logo; the same button sits in the footer then. */}
      {!isMobile && !rail && (
        <Button variant="ghost" shape="square" size="sm" icon={<SidebarSimpleIcon />} aria-label={t('nav.hideSidebar')} title={t('nav.hideSidebar')} onClick={() => setHidden(true)} />
      )}
    </div>
  )
}

/**
 * Bottom of the sidebar: "Arrange menu" (choose and order the entries). In the icon rail, which has no room
 * beside the logo, the hide button sits here too.
 */
function SidebarFooter() {
  const { state, isMobile } = useSidebar()
  const { setHidden, available } = useContext(SidebarHiddenCtx)
  const { t } = useI18n()
  const rail = !isMobile && state === 'collapsed'
  const showArrange = useArrangeButtonVisible()
  // With the arrange button switched off (in Settings) a full-width sidebar has nothing left for a footer.
  if (!rail && !showArrange) return null
  return (
    // Kumo's footer is a fixed 48px with overflow hidden: two stacked buttons need more, so the rail's footer grows to fit.
    <Sidebar.Footer className={rail ? 'h-auto flex-col justify-center gap-1 py-2' : undefined}>
      {showArrange && (
        <MenuEditorDialog
          groups={available}
          trigger={(props) =>
            rail ? (
              <Button {...props} variant="ghost" shape="square" size="sm" icon={<GearSixIcon />} aria-label={t('menuset.title')} title={t('menuset.title')} />
            ) : (
              <Button {...props} variant="ghost" size="sm" icon={<GearSixIcon />} className="w-full justify-start">{t('menuset.title')}</Button>
            )
          }
        />
      )}
      {rail && (
        <Button variant="ghost" shape="square" size="sm" icon={<SidebarSimpleIcon />} aria-label={t('nav.hideSidebar')} title={t('nav.hideSidebar')} onClick={() => setHidden(true)} />
      )}
    </Sidebar.Footer>
  )
}

/** Closes the mobile sidebar sheet after navigating to another page. */
function CloseMobileSidebarOnNavigate() {
  const { pathname } = useLocation()
  const { isMobile, setOpenMobile } = useSidebar()
  useEffect(() => {
    if (isMobile) setOpenMobile(false)
  }, [pathname, isMobile, setOpenMobile])
  return null
}

function AppHeader() {
  const { me } = useAuth()
  const { t } = useI18n()
  const { pathname } = useLocation()
  const { isMobile } = useSidebar()
  const { hidden, setHidden } = useContext(SidebarHiddenCtx)
  // The balance lives in one place: the account menu when it is switched on there, the bar otherwise.
  const balanceInMenu = !useHiddenUserMenuItems().includes('balance')

  const group = NAV.find((g) => leaves(g.items).some((i) => isActive(pathname, i.to)))
  const page = group && leaves(group.items).find((i) => isActive(pathname, i.to))

  return (
    // 58px + kumo-line border match Kumo's Sidebar.Header so the two bars line up.
    <header className="sticky top-0 z-10 flex h-[58px] shrink-0 items-center gap-2 border-b border-kumo-line bg-kumo-base px-4">
      {/* On phones the bottom tab bar carries the navigation, so the header is just brand, balance, notices and account. */}
      {isMobile && <Link to="/home"><Logo compact /></Link>}
      {!isMobile && hidden && (
        <div className="flex items-center gap-2">
          <Link to="/home" className="flex items-center"><Logo /></Link>
          <Button variant="ghost" shape="square" size="sm" icon={<SidebarSimpleIcon />} aria-label={t('nav.showSidebar')} title={t('nav.showSidebar')} onClick={() => setHidden(false)} />
        </div>
      )}
      {!isMobile && group && page && (
        <Breadcrumbs className="ml-1 hidden min-w-0 sm:flex">
          {group.label ? (
            <>
              <Breadcrumbs.Link href={leaves(group.items).find((i) => !i.hidden)?.to ?? '/home'}>{t(group.label)}</Breadcrumbs.Link>
              <Breadcrumbs.Separator />
            </>
          ) : null}
          <Breadcrumbs.Current>{t(page.label)}</Breadcrumbs.Current>
        </Breadcrumbs>
      )}
      <div className="ml-auto flex items-center gap-3">
        {!balanceInMenu && (
          <LinkButton href="/billing" variant="outline" size="sm" icon={<WalletIcon />} title={t('header.balance')}>
          <span className="font-mono">{formatBalance(me?.balance_nano ?? 0)}</span>
        </LinkButton>
        )}
        <NotificationBell />
        <UserMenu />
      </div>
    </header>
  )
}

const TABS: { to: string; label: MessageKey; icon: ComponentType<{ className?: string }> }[] = [
  { to: '/home', label: 'nav.home', icon: HouseSimpleIcon },
  { to: '/playground', label: 'nav.playground', icon: ChatsCircleIcon },
  { to: '/keys', label: 'nav.apiKeys', icon: KeyIcon },
  { to: '/billing', label: 'nav.billing', icon: WalletIcon },
]

/** Phone-only bottom navigation: the four things used most, and a button that opens the full menu. */
function MobileTabBar() {
  const { t } = useI18n()
  const { pathname } = useLocation()
  const { isMobile, toggleSidebar } = useSidebar()
  if (!isMobile) return null
  const item = 'flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium'
  return (
    <nav aria-label={t('nav.openMenu')} className="sticky bottom-0 z-10 flex shrink-0 border-t border-kumo-line bg-kumo-base pb-[env(safe-area-inset-bottom)]">
      {TABS.map(({ to, label, icon: Icon }) => (
        <NavLink key={to} to={to} className={`${item} ${isActive(pathname, to) ? 'text-kumo-brand' : 'text-kumo-subtle'}`} aria-current={isActive(pathname, to) ? 'page' : undefined}>
          <Icon className="text-xl" />
          {t(label)}
        </NavLink>
      ))}
      <button type="button" onClick={toggleSidebar} className={`${item} text-kumo-subtle`}>
        <ListBulletsIcon className="text-xl" />
        {t('nav.more')}
      </button>
    </nav>
  )
}

export function AppLayout() {
  const { me } = useAuth()
  const isPhone = useMediaQuery('(max-width: 767px)') // Kumo's mobile breakpoint: the sidebar is a sheet there, never "hidden"
  const [hidden, setHiddenState] = useState(() => localStorage.getItem(HIDDEN_KEY) === '1')
  const [style, setStyleState] = useState<SidebarStyle>(() => (localStorage.getItem(STYLE_KEY) === 'icons' ? 'icons' : 'full'))
  const setStyle = (v: SidebarStyle) => {
    setStyleState(v)
    localStorage.setItem(STYLE_KEY, v)
    setHidden(false) // picking a style means you want to see the sidebar
  }
  const setHidden = (v: boolean) => {
    setHiddenState(v)
    localStorage.setItem(HIDDEN_KEY, v ? '1' : '0')
  }
  const { t } = useI18n()
  const { pathname } = useLocation()
  const { data: billing } = useQuery({ ...billingConfigQuery, enabled: !!me })
  // The formatters read the deployment currency from module state; set it before the pages below render.
  setCurrency(billing)
  const { data: affiliate } = useQuery({ queryKey: ['affiliate'], queryFn: () => api<{ enabled: boolean }>('/me/affiliate'), enabled: !!me, staleTime: 60_000 })
  const { data: support } = useQuery({ ...supportQuery, enabled: !!me })
  const { data: freeTokens } = useQuery({ queryKey: ['free-tokens', 'status'], queryFn: () => api<{ active: boolean }>('/me/free-tokens/status'), enabled: !!me, staleTime: 60_000 })
  const shown = (i: NavItem) =>
    (!i.affiliate || !!affiliate?.enabled) && (!i.support || !!support?.visible) && (!i.tickets || !!support?.tickets_enabled) && (!i.freeTokens || !!freeTokens?.active)
  const available = NAV.map((g) => ({
    ...g,
    items: g.items.filter((i) => shown(i) && !i.hidden),
  })).filter((g) => g.items.length > 0) // a section with nothing to show leaves no empty heading behind
  const prefs = useMenuPrefs()
  const groups = applyMenuPrefs(available, prefs)
  // Each page opens at the top; the content area, not the window, is what scrolls.
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 })
  }, [pathname])

  return (
    <div className="flex h-screen flex-col bg-kumo-recessed">
    <SidebarHiddenCtx.Provider value={{ hidden, setHidden, style, setStyle, groups, available }}>
    <Sidebar.Provider
      // On a phone Kumo reads the sheet's open state from this prop when it is set, which would pin the sheet open: leave it uncontrolled there.
      open={isPhone ? undefined : style === 'full'}
      collapsible="icon"
      contained
      className="min-h-0 flex-1 overflow-hidden bg-kumo-recessed"
    >
      {/* Hidden means not rendered: Kumo only reacts to `open`, so switching the rail to "offcanvas" left it on screen. */}
      {!(hidden && !isPhone) && (
      <Sidebar>
        <Sidebar.Header>
          <SidebarBrand />
        </Sidebar.Header>
        <Sidebar.Content>
          {groups.map((g) => (
            <Fragment key={g.label ?? 'top'}>
              <Sidebar.Group>
                {g.label && <Sidebar.GroupLabel>{t(g.label)}</Sidebar.GroupLabel>}
                <Sidebar.Menu>
                  {g.items.map((item) =>
                    item.children ? (
                      <Sidebar.MenuItem key={item.label}>
                        <Sidebar.Collapsible defaultOpen={item.children.some((c) => isActive(pathname, c.to))}>
                          <Sidebar.CollapsibleTrigger
                            render={
                              <Sidebar.MenuButton icon={item.icon} tooltip={t(item.label)}>
                                {t(item.label)}
                                <Sidebar.MenuChevron />
                              </Sidebar.MenuButton>
                            }
                          />
                          <Sidebar.CollapsibleContent>
                            <Sidebar.MenuSub>
                              {item.children.map((c) => (
                                <Sidebar.MenuSubButton key={c.to} href={c.to} active={isActive(pathname, c.to)}>
                                  {t(c.label)}
                                </Sidebar.MenuSubButton>
                              ))}
                            </Sidebar.MenuSub>
                          </Sidebar.CollapsibleContent>
                        </Sidebar.Collapsible>
                      </Sidebar.MenuItem>
                    ) : (
                      <Sidebar.MenuButton
                        key={item.to}
                        href={item.to}
                        icon={item.icon}
                        tooltip={t(item.label)}
                        active={isActive(pathname, item.to)}
                      >
                        {t(item.label)}
                      </Sidebar.MenuButton>
                    ),
                  )}
                </Sidebar.Menu>
              </Sidebar.Group>
            </Fragment>
          ))}
        </Sidebar.Content>
        <SidebarFooter />
      </Sidebar>
      )}

      <CloseMobileSidebarOnNavigate />
      <div key={`${billing?.currency ?? ''}:${billing?.epoch ?? 0}`} ref={scroller} className="flex min-w-0 flex-1 flex-col overflow-y-auto">
        <AppHeader />
        {/* The playground fills the whole content area, edge to edge. */}
        <main className={`mx-auto w-full flex-1 ${pathname === '/playground' ? 'flex min-h-0 flex-col' : 'max-w-6xl px-4 py-8 sm:px-6'}`}>
          <Suspense fallback={<PageLoader />}>
            <Outlet />
          </Suspense>
        </main>
        <MobileTabBar />
      </div>
    </Sidebar.Provider>
    </SidebarHiddenCtx.Provider>
    </div>
  )
}
