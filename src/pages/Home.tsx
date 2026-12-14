import { Button, LinkButton } from '@cloudflare/kumo'
import { EyeSlashIcon, SidebarSimpleIcon, SlidersHorizontalIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { AnnouncementBox, useAnnouncements } from '../components/Announcements'
import { HOME_CARD_META, SIZE_SPAN } from '../components/home/homeCardMeta'
import { renderHomeCard, useFirstLog, useKeyCount, useLowBalance, type SetupStep } from '../components/home/HomeCards'
import { HomeLayoutDialog } from '../components/home/HomeLayoutDialog'
import { useSidebarMenu } from '../components/Layout'
import { PageHeader, Panel, useToast } from '../components/ui'
import { useI18n } from '../i18n'
import { useAuth } from '../lib/auth'
import { sizeOf, useHomeLayout } from '../lib/homeLayout'
import { setShortcutsVisible, useShortcutsVisible } from '../lib/menuPrefs'

/**
 * Notices as a single line: the newest one, and a link that unfolds the rest. The bell holds them all as well.
 */
function AnnouncementStrip() {
  const { t } = useI18n()
  const { items, dismiss } = useAnnouncements()
  const [all, setAll] = useState(false)
  if (!items.length) return null
  const shown = all ? items : items.slice(0, 1)
  return (
    <section aria-label={t('home.announce.title')} className="space-y-2">
      {shown.map((a) => (
        <AnnouncementBox key={a.id} severity={a.severity} title={a.title} body={a.body} onDismiss={a.dismissible ? () => dismiss(a) : undefined} />
      ))}
      {items.length > 1 && (
        <button type="button" className="text-sm text-kumo-link hover:underline" aria-expanded={all} onClick={() => setAll((v) => !v)}>
          {t(all ? 'home.announce.less' : 'home.announce.more', { n: items.length - 1 })}
        </button>
      )}
    </section>
  )
}

/** Shown only while the sidebar is hidden: the sidebar's links, as buttons. */
function MenuShortcuts() {
  const { t } = useI18n()
  const { shortcutsNeeded, showSidebar, groups } = useSidebarMenu()
  const enabled = useShortcutsVisible()
  const toast = useToast()
  if (!shortcutsNeeded || !enabled) return null
  // Collapsible entries are opened up into their pages; Home itself is where we already are.
  const sections = groups
    .map((g) => ({ label: g.label, items: g.items.flatMap((i) => i.children ?? [i]).filter((i) => i.to !== '/home') }))
    .filter((g) => g.items.length > 0)
  return (
    <Panel
      title={t('home.shortcuts.title')}
      actions={
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" icon={<SidebarSimpleIcon />} onClick={showSidebar}>{t('nav.showSidebar')}</Button>
          <Button
            variant="ghost"
            size="sm"
            icon={<EyeSlashIcon />}
            onClick={() => {
              setShortcutsVisible(false)
              toast.success(t('home.shortcuts.hidden'), t('home.shortcuts.hiddenDesc'))
            }}
          >
            {t('home.shortcuts.hide')}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {sections.map((g) => (
          <div key={g.label ?? 'top'} className="space-y-2">
            {g.label && <p className="text-xs font-medium tracking-wide text-kumo-subtle uppercase">{t(g.label)}</p>}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {g.items.map((i) => (
                <LinkButton key={i.to} href={i.to} variant="secondary" icon={<i.icon />} className="w-full justify-start">
                  {t(i.label)}
                </LinkButton>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Panel>
  )
}

export default function Home() {
  const { t } = useI18n()
  const { me } = useAuth()
  const layout = useHomeLayout()
  const lowBalance = useLowBalance()
  const { data: keyPage, isLoading: keysLoading } = useKeyCount()
  const { data: logs, isLoading: logsLoading } = useFirstLog()

  const balance = me?.balance_nano ?? 0
  const steps: SetupStep[] = [
    { done: balance > 0, title: 'qs.s1Title', desc: 'qs.s1DescShort', cta: 'user.topUp', to: '/billing' },
    { done: (keyPage?.total ?? 0) > 0, title: 'qs.s2Title', desc: 'qs.s2Desc', cta: 'home.cta.key', to: '/keys' },
    { done: (logs?.total ?? 0) > 0, title: 'qs.s3Title', desc: 'qs.s3Desc', cta: 'qs.tryPlayground', to: '/playground' },
  ]
  // Hold the checklist back until the counts are known, so it doesn't flash for returning users.
  const setupPending = !keysLoading && !logsLoading && steps.some((s) => !s.done)
  const cards = layout.order.filter((id) => !layout.hidden.includes(id) && (id !== 'setup' || setupPending))

  // The one thing worth doing next: the first open setup step, else topping up when the balance is low, else trying it out.
  const next = steps.find((s) => !s.done)
  const primary = next ? { label: t(next.cta), to: next.to } : lowBalance ? { label: t('user.topUp'), to: '/billing' } : { label: t('qs.tryPlayground'), to: '/playground' }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title={me?.name ? t('qs.greeting', { name: me.name.split(' ')[0] }) : t('nav.home')}
        description={t('home.subtitle')}
        actions={
          <>
            <HomeLayoutDialog trigger={(p) => <Button {...p} variant="ghost" size="sm" icon={<SlidersHorizontalIcon />}>{t('homeedit.title')}</Button>} />
            {setupPending || !keysLoading ? <LinkButton href={primary.to} variant="primary">{primary.label}</LinkButton> : null}
          </>
        }
      />

      <MenuShortcuts />

      <AnnouncementStrip />

      {cards.length === 0 ? (
        <Panel title={t('home.empty.title')}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-kumo-subtle">{t('home.empty.desc')}</p>
            <HomeLayoutDialog trigger={(p) => <Button {...p} variant="secondary">{t('homeedit.title')}</Button>} />
          </div>
        </Panel>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-6 md:gap-4">
          {cards.map((id) => (
            // Every card fills its cell (the card's own body stretches too), so a row of cards has an even height.
            <div key={id} data-card={id} aria-label={t(HOME_CARD_META[id].label)} className={`min-w-0 ${SIZE_SPAN[sizeOf(layout, id)]} [&>*]:h-full [&>*>.bg-kumo-base]:flex-1`}>
              {renderHomeCard(id, sizeOf(layout, id), steps)}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
