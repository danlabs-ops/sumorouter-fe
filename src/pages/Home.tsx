import { firstNameOf } from '../lib/displayName'
import { Button, LinkButton } from '@cloudflare/kumo'
import { SlidersHorizontalIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AnnouncementBox, useAnnouncements } from '../components/Announcements'
import { HOME_CARD_META, SIZE_SPAN } from '../components/home/homeCardMeta'
import { renderHomeCard, useFirstLog, useKeyCount, useLowBalance, type SetupStep } from '../components/home/HomeCards'
import { MenuEditorDialog } from '../components/MenuEditor'
import { MenuShortcuts } from '../components/home/MenuShortcuts'
import { useSidebarSettings } from '../components/Layout'
import { PageHeader, Panel } from '../components/ui'
import { useI18n } from '../i18n'
import type { LiveAnnouncement } from '../lib/api'
import { useAuth } from '../lib/auth'
import { cardInMode, sizeOf, useHomeLayout, type HomeCard, type HomeLayout } from '../lib/homeLayout'
import { useMediaQuery } from '../lib/useMediaQuery'

/** Important notices that always show (up to this many), and how many rows the strip holds in all. */
const MAX_IMPORTANT = 5
const STRIP_ROWS = 3
/** On a phone the strip would push the page down: two rows at most, the rest one link away. */
const PHONE_ROWS = 2

const newestFirst = (a: LiveAnnouncement, b: LiveAnnouncement) => Date.parse(b.starts_at) - Date.parse(a.starts_at) || 0

/**
 * Which notices the strip shows up front: critical ones first, then warnings (up to MAX_IMPORTANT in all),
 * then info and success notices to fill the rows up to STRIP_ROWS. Everything else folds under "see more".
 */
function pickShown(items: LiveAnnouncement[], maxImportant = MAX_IMPORTANT, rows = STRIP_ROWS) {
  const critical = items.filter((a) => a.severity === 'critical').sort(newestFirst)
  const warning = items.filter((a) => a.severity === 'warning').sort(newestFirst)
  const rest = items.filter((a) => a.severity !== 'critical' && a.severity !== 'warning').sort(newestFirst)
  const important = [...critical, ...warning].slice(0, maxImportant)
  const room = Math.max(0, rows - important.length)
  const shown = [...important, ...rest.slice(0, room)]
  const ids = new Set(shown.map((a) => a.id))
  const ordered = [...critical, ...warning, ...rest]
  return { shown, hidden: ordered.filter((a) => !ids.has(a.id)) }
}

/**
 * Notices from the admins: critical and warning ones always show (up to five); info and success ones
 * fill the rest of three rows. The others are one link away, on the announcements page.
 */
function AnnouncementStrip() {
  const { t } = useI18n()
  const { items, dismiss } = useAnnouncements()
  const phone = useMediaQuery('(max-width: 767px)')
  if (!items.length) return null
  const { shown, hidden } = phone ? pickShown(items, PHONE_ROWS, PHONE_ROWS) : pickShown(items)
  return (
    <section aria-label={t('home.announce.title')} className="space-y-2">
      {shown.map((a) => (
        <AnnouncementBox key={a.id} severity={a.severity} title={a.title} body={a.body} onDismiss={a.dismissible ? () => dismiss(a) : undefined} />
      ))}
      {hidden.length > 0 && (
        <Link to="/announcements" className="inline-block text-sm text-kumo-link hover:underline">
          {t('home.announce.more', { n: hidden.length })}
        </Link>
      )}
    </section>
  )
}

/**
 * On a phone the small cards sit two to a row. When a run of small cards has an odd number, the last one would be left
 * alone in half a row, so it takes the whole row instead.
 */
function aloneOnPhone(cards: HomeCard[], i: number, layout: HomeLayout) {
  if (sizeOf(layout, cards[i]) !== 'sm') return false
  let start = i
  while (start > 0 && sizeOf(layout, cards[start - 1]) === 'sm') start--
  let end = i
  while (end < cards.length - 1 && sizeOf(layout, cards[end + 1]) === 'sm') end++
  return end === i && (end - start + 1) % 2 === 1
}

export default function Home() {
  const { t } = useI18n()
  const { me } = useAuth()
  const layout = useHomeLayout()
  const [arrangeOpen, setArrangeOpen] = useState(false)
  const { available } = useSidebarSettings()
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
  const cards = layout.order.filter((id) => cardInMode(layout.offersSplit, id) && !layout.hidden.includes(id) && (id !== 'setup' || setupPending))

  // The one thing worth doing next: the first open setup step, else topping up when the balance is low, else trying it out.
  const next = steps.find((s) => !s.done)
  const primary = next ? { label: t(next.cta), to: next.to } : lowBalance ? { label: t('user.topUp'), to: '/billing' } : { label: t('qs.tryPlayground'), to: '/playground' }

  return (
    <div className="mx-auto flex min-h-full max-w-6xl flex-col gap-6">
      {!layout.welcomeHidden && (
        // PageHeader carries its own bottom margin; the flex gap would add to it.
        <div className="-mb-6">
          <PageHeader
            title={firstNameOf(me) ? t('qs.greeting', { name: firstNameOf(me) }) : t('nav.home')}
            description={t('home.subtitle')}
            actions={
              <>
                <Button variant="ghost" size="sm" icon={<SlidersHorizontalIcon />} onClick={() => setArrangeOpen(true)}>{t('homeedit.title')}</Button>
                {setupPending || !keysLoading ? <LinkButton href={primary.to} variant="primary">{primary.label}</LinkButton> : null}
              </>
            }
          />
        </div>
      )}

      <MenuShortcuts />

      <AnnouncementStrip />

      {cards.length === 0 ? (
        <Panel title={t('home.empty.title')}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-kumo-subtle">{t('home.empty.desc')}</p>
            <Button variant="secondary" onClick={() => setArrangeOpen(true)}>{t('homeedit.title')}</Button>
          </div>
        </Panel>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-6 md:gap-4">
          {cards.map((id, i) => (
            // Every card fills its cell (the card's own body stretches too), so a row of cards has an even height.
            <div key={id} data-card={id} aria-label={t(HOME_CARD_META[id].label)} className={`min-w-0 ${SIZE_SPAN[sizeOf(layout, id)]} ${aloneOnPhone(cards, i, layout) ? 'col-span-2' : ''} [&>*]:h-full [&>*>.bg-kumo-base]:flex-1`}>
              {renderHomeCard(id, sizeOf(layout, id), steps)}
            </div>
          ))}
        </div>
      )}

      {/* With the welcome card hidden, "Arrange Home" sits at the bottom, on the right: at the foot of the screen when the page is short (mt-auto), after the last card when it is long. When every card is hidden, the empty-state card above already has the button. */}
      {layout.welcomeHidden && cards.length > 0 && (
        <div className="mt-auto flex justify-end">
          <Button variant="ghost" size="sm" icon={<SlidersHorizontalIcon />} onClick={() => setArrangeOpen(true)}>{t('homeedit.title')}</Button>
        </div>
      )}

      {/* One dialog for every button above, so it stays open when the welcome card is hidden from inside it. */}
      <MenuEditorDialog groups={available} initialTab="home" open={arrangeOpen} onOpenChange={setArrangeOpen} />
    </div>
  )
}
