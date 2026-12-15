import { nameOf } from '../lib/displayName'
import { Button, LinkButton, Switch, Text } from '@cloudflare/kumo'
import {
  ArrowCounterClockwiseIcon,
  ListBulletsIcon,
  MonitorIcon,
  MoonIcon,
  SquaresFourIcon,
  SunIcon,
} from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { LowBalanceAlertButton } from '../components/LowBalanceAlert'
import { useSidebarSettings } from '../components/Layout'
import { MenuEditorDialog } from '../components/MenuEditor'
import { PrefButton, PrefGroup } from '../components/PrefControls'
import { PageHeader, Panel, useToast } from '../components/ui'
import { LANGS, useI18n } from '../i18n'
import { useAuth } from '../lib/auth'
import { formatDate } from '../lib/format'
import {
  hasMenuPrefs,
  resetMenuPrefs,
  setArrangeButtonVisible,
  setShortcutsVisible,
  useArrangeButtonVisible,
  useMenuPrefs,
  useShortcutsVisible,
} from '../lib/menuPrefs'
import { isDefaultLayout, resetHomeLayout, useHomeLayout } from '../lib/homeLayout'
import { resetShortcutFavourites, useShortcutFavourites } from '../lib/shortcutFavourites'
import { useColorMode, type ThemePref } from '../lib/theme'
import { ORDER_ITEMS, isDefaultHidden, resetUserMenu, setUserLabel, useHiddenUserMenuItems, useUserLabel, useUserMenuOrder } from '../lib/userMenuPrefs'

/** One setting: its name and a line of explanation on the left, the control on the right. */
function Row({ title, desc, children }: { title: string; desc?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <p className="text-sm font-medium text-kumo-strong">{title}</p>
        {desc && <Text variant="secondary" size="sm">{desc}</Text>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

/** A binary setting as a switch; the visible name sits in the row, the switch carries it for screen readers. */
function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <Switch aria-label={label} checked={checked} onCheckedChange={onChange} />
}

/** One of the theme choices, drawn as a small preview of the result. */
function ThemeCard({ value, current, onPick }: { value: ThemePref; current: ThemePref; onPick: (v: ThemePref) => void }) {
  const { t } = useI18n()
  const active = current === value
  const label = t(value === 'light' ? 'pref.themeLight' : value === 'dark' ? 'pref.themeDark' : 'pref.themeSystem')
  const Icon = value === 'light' ? SunIcon : value === 'dark' ? MoonIcon : MonitorIcon
  const surface = (dark: boolean) => (
    <div className={`flex h-full flex-col gap-1 p-2 ${dark ? 'bg-[#0b1017]' : 'bg-[#f5f8fc]'}`}>
      <span className={`h-1.5 w-1/2 rounded-full ${dark ? 'bg-white/30' : 'bg-black/15'}`} />
      <span className={`h-5 rounded ${dark ? 'bg-[#16202c]' : 'bg-white'} shadow-sm`} />
      <span className="h-1.5 w-1/3 rounded-full bg-[#0a84ff]" />
    </div>
  )
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      aria-label={label}
      onClick={() => onPick(value)}
      className={`flex min-w-0 flex-col gap-2 rounded-lg border p-2 text-left transition-colors ${active ? 'border-kumo-brand ring-1 ring-kumo-brand' : 'border-kumo-line hover:border-kumo-interact'}`}
    >
      <span className="block h-16 overflow-hidden rounded-md border border-kumo-hairline">
        {value === 'system' ? (
          // Half and half: the device decides which one you see.
          <span className="grid h-full grid-cols-2">
            {surface(false)}
            {surface(true)}
          </span>
        ) : (
          surface(value === 'dark')
        )}
      </span>
      <span className="flex items-center gap-1.5 px-0.5 text-sm font-medium text-kumo-strong">
        <Icon size={15} />
        {label}
      </span>
    </button>
  )
}

/** Settings: how the console looks and behaves. The profile, password and 2FA stay on the account page. */
export default function Preferences() {
  const { t, lang, setLang } = useI18n()
  const toast = useToast()
  const { me } = useAuth()
  const { pref, setPref } = useColorMode()
  const { style, setStyle, hidden, setHidden, available, isMobile } = useSidebarSettings()
  const menuPrefs = useMenuPrefs()
  const arrangeButton = useArrangeButtonVisible()
  const shortcuts = useShortcutsVisible()
  const hiddenUserItems = useHiddenUserMenuItems()
  const userLabel = useUserLabel()
  const menuOrder = useUserMenuOrder()
  const homeLayout = useHomeLayout()
  const shortcutFavourites = useShortcutFavourites()
  const customised =
    style !== 'full' || hidden || hasMenuPrefs(menuPrefs) || !arrangeButton || !shortcuts || !isDefaultHidden(hiddenUserItems) ||
    menuOrder.some((id, i) => id !== ORDER_ITEMS[i]) || userLabel !== 'account' || !isDefaultLayout(homeLayout) || shortcutFavourites !== null

  const resetAll = () => {
    resetMenuPrefs()
    setArrangeButtonVisible(true)
    setShortcutsVisible(true)
    resetUserMenu()
    resetHomeLayout()
    resetShortcutFavourites()
    setStyle('full') // also brings the sidebar back
    setHidden(false)
    toast.success(t('pref.resetDone'))
  }

  const fullName = nameOf(me)
  const initial = (fullName || me?.email || '?').charAt(0).toUpperCase()

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader title={t('nav.preferences')} description={t('pref.subtitle')} />

      <Panel title={t('pref.tab.account')}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-kumo-brand text-lg font-semibold text-white">{initial}</span>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-kumo-strong">{fullName || me?.email}</p>
              {fullName && <p className="truncate text-sm text-kumo-subtle">{me?.email}</p>}
              {me?.created_at && <p className="text-xs text-kumo-subtle">{t('pref.profileSince', { date: formatDate(me.created_at) })}</p>}
            </div>
          </div>
          <LinkButton href="/settings" variant="secondary">{t('nav.account')}</LinkButton>
        </div>
        <p className="mt-4 border-t border-kumo-hairline pt-3 text-sm text-kumo-subtle">{t('pref.accountDesc')}</p>
      </Panel>

      <Panel title={t('pref.tab.appearance')}>
        <div className="divide-y divide-kumo-hairline">
          <div className="space-y-3 pb-4">
            <div>
              <p className="text-sm font-medium text-kumo-strong">{t('prefs.theme')}</p>
              <Text variant="secondary" size="sm">{t('pref.themeDesc')}</Text>
            </div>
            <div role="radiogroup" aria-label={t('prefs.theme')} className="grid max-w-md grid-cols-3 gap-2 sm:gap-3">
              {(['light', 'dark', 'system'] as const).map((v) => (
                <ThemeCard key={v} value={v} current={pref} onPick={setPref} />
              ))}
            </div>
          </div>
          <div className="pt-4">
            <Row title={t('header.language')} desc={t('pref.langDesc')}>
              <PrefGroup label={t('header.language')}>
                {LANGS.map((l) => (
                  <PrefButton key={l.value} active={lang === l.value} label={l.label} onClick={() => setLang(l.value)}>
                    {l.label}
                  </PrefButton>
                ))}
              </PrefGroup>
            </Row>
          </div>
        </div>
      </Panel>

      <>
        <Panel title={t('pref.homePanel')}>
          <div className="divide-y divide-kumo-hairline">
          <Row title={t('pref.homeLayout')} desc={t('pref.homeLayoutDesc')}>
            <MenuEditorDialog groups={available} initialTab="home" trigger={(p) => <Button {...p} variant="secondary">{t('menued.arrange')}</Button>} />
          </Row>
          {!isMobile && (
            <Row title={t('pref.shortcutFavs')} desc={t('pref.shortcutFavsDesc')}>
              <MenuEditorDialog groups={available} initialTab="shortcuts" trigger={(p) => <Button {...p} variant="secondary">{t('menued.arrange')}</Button>} />
            </Row>
          )}
          </div>
        </Panel>

        <Panel title={t('pref.sidebarGroup')}>
          <div className="divide-y divide-kumo-hairline">
            {/* The sidebar is a sheet on phones, so these two only mean something on a wider screen. */}
            {!isMobile && (
              <>
                <Row title={t('pref.sidebarStyleTitle')} desc={t('pref.sidebarDesc')}>
                  <PrefGroup label={t('nav.sidebarStyle')}>
                    <PrefButton active={style === 'full'} label={t('nav.sidebarFull')} onClick={() => setStyle('full')}><ListBulletsIcon size={15} />{t('nav.sidebarFull')}</PrefButton>
                    <PrefButton active={style === 'icons'} label={t('nav.sidebarIcons')} onClick={() => setStyle('icons')}><SquaresFourIcon size={15} />{t('nav.sidebarIcons')}</PrefButton>
                  </PrefGroup>
                </Row>
                <Row title={t('pref.sidebarVisible')} desc={t('pref.sidebarVisibleDesc')}>
                  <Toggle label={t('pref.sidebarVisible')} checked={!hidden} onChange={(v) => setHidden(!v)} />
                </Row>
              </>
            )}
            <Row title={t('pref.menuLayout')} desc={t('pref.menuDesc')}>
              <MenuEditorDialog groups={available} initialTab="sidebar" trigger={(p) => <Button {...p} variant="secondary">{t('menued.arrange')}</Button>} />
            </Row>
            <Row title={t('pref.arrangeButton')} desc={t('pref.arrangeButtonDesc')}>
              <Toggle label={t('pref.arrangeButton')} checked={arrangeButton} onChange={setArrangeButtonVisible} />
            </Row>
            {!isMobile && (
              <Row title={t('pref.shortcuts')} desc={t('pref.shortcutsDesc')}>
                <Toggle label={t('pref.shortcuts')} checked={shortcuts} onChange={setShortcutsVisible} />
              </Row>
            )}
          </div>
        </Panel>

        <Panel title={t('pref.userMenu')}>
          <div className="divide-y divide-kumo-hairline">
            <Row title={t('pref.userLabel')} desc={fullName ? t('pref.userLabelDesc') : `${t('pref.userLabelDesc')} ${t('pref.userLabelNoName')}`}>
              <PrefGroup label={t('pref.userLabel')}>
                <PrefButton active={userLabel === 'account'} label={t('user.account')} onClick={() => setUserLabel('account')}>{t('user.account')}</PrefButton>
                <PrefButton active={userLabel === 'name'} label={t('pref.labelName')} onClick={() => setUserLabel('name')}>{t('pref.labelName')}</PrefButton>
                <PrefButton active={userLabel === 'email'} label={t('pref.labelEmail')} onClick={() => setUserLabel('email')}>{t('pref.labelEmail')}</PrefButton>
              </PrefGroup>
            </Row>
            <Row title={t('pref.accountMenuLayout')} desc={t('pref.userMenuDesc')}>
              <MenuEditorDialog groups={available} initialTab="account" trigger={(p) => <Button {...p} variant="secondary">{t('menued.arrange')}</Button>} />
            </Row>
          </div>
        </Panel>
      </>

      <Panel title={t('pref.tab.notifications')}>
        <div className="divide-y divide-kumo-hairline">
          <Row title={t('pref.lowBalanceTitle')} desc={t('pref.lowBalanceDesc')}>
            <LowBalanceAlertButton />
          </Row>
        </div>
      </Panel>

      <Panel title={t('pref.tab.advanced')}>
        <Row title={t('pref.resetAll')} desc={t('pref.resetAllDesc')}>
          <Button variant="secondary" icon={<ArrowCounterClockwiseIcon />} disabled={!customised} onClick={resetAll}>{t('menuset.reset')}</Button>
        </Row>
        <p className="mt-3 border-t border-kumo-hairline pt-3 text-xs text-kumo-subtle">{t('pref.resetAllScope')}</p>
      </Panel>
    </div>
  )
}
