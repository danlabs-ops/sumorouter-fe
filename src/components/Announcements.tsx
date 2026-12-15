import { Button, Popover } from '@cloudflare/kumo'
import { BellIcon, CheckCircleIcon, InfoIcon, WarningCircleIcon, WarningIcon, XIcon } from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
import { useEffect, type ComponentType, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'
import { api, type LiveAnnouncement, type Severity } from '../lib/api'
import { useAuth } from '../lib/auth'
import { dropLegacyHistory, markCleared, useNotificationStore } from '../lib/notifications'

const SEVERITY_STYLE: Record<Severity, { box: string; icon: ComponentType<{ className?: string }> }> = {
  info: { box: 'border-kumo-info/40 bg-kumo-info/10', icon: InfoIcon },
  success: { box: 'border-kumo-success/40 bg-kumo-success/10', icon: CheckCircleIcon },
  warning: { box: 'border-kumo-warning/40 bg-kumo-warning/10', icon: WarningIcon },
  critical: { box: 'border-kumo-danger/40 bg-kumo-danger/10', icon: WarningCircleIcon },
}

/** `bar` is the full-width strip above the app; otherwise a boxed card. `meta` is a small line under the text. */
export function AnnouncementBox({ severity, title, body, onDismiss, bar, meta, muted }: {
  severity: Severity
  title: string
  body: string
  onDismiss?: () => void
  bar?: boolean
  meta?: ReactNode
  /** Already read: drawn quieter. */
  muted?: boolean
}) {
  const { t } = useI18n()
  const { box, icon: Icon } = SEVERITY_STYLE[severity] ?? SEVERITY_STYLE.info
  return (
    <div
      role={severity === 'critical' ? 'alert' : 'status'}
      className={`flex gap-3 ${bar ? `min-h-11 items-center border-b py-1.5 pr-2 pl-4 ${box}` : `items-start rounded-lg border px-4 py-2.5 ${box}`} ${muted ? 'opacity-60' : ''}`}
    >
      <Icon className={`shrink-0 text-lg ${bar ? '' : 'mt-0.5'}`} />
      <div className={`min-w-0 flex-1 text-sm break-words ${bar ? 'py-1' : ''}`}>
        <span className="font-semibold text-kumo-strong">{title}</span>
        {body && <span className="whitespace-pre-line text-kumo-default">{bar ? ' · ' : '\n'}{body}</span>}
        {meta && <span className="mt-0.5 block text-xs text-kumo-subtle">{meta}</span>}
      </div>
      {onDismiss && <Button size="sm" variant="ghost" shape="square" icon={<XIcon />} aria-label={t('announce.dismiss')} onClick={onDismiss} />}
    </div>
  )
}

/**
 * Notices from the admins, shared by the home page, the bell and the announcements page.
 * `live` is everything the server lists; `items` are the ones not marked read yet.
 * Marking read only remembers the notice's id in this browser: nothing is dismissed on the server
 * and no notice text is stored here, so a notice that is no longer listed simply isn't shown.
 */
export function useAnnouncements() {
  const { me } = useAuth()
  const userId = me?.id
  const { data } = useQuery({
    queryKey: ['announcements'],
    queryFn: () => api<LiveAnnouncement[]>('/me/announcements'),
    refetchInterval: 5 * 60_000,
  })
  const store = useNotificationStore(userId)

  useEffect(() => {
    dropLegacyHistory(userId)
  }, [userId])

  const cleared = new Set(store.cleared)
  const live = Array.isArray(data) ? data : []
  const items = live.filter((a) => !cleared.has(a.id))

  const clear = (list: LiveAnnouncement[]) => {
    if (!list.length) return
    markCleared(userId, list.map((a) => a.id))
  }

  return {
    items,
    live,
    isRead: (id: string) => cleared.has(id),
    dismiss: (a: LiveAnnouncement) => clear([a]),
    clearAll: () => clear(items),
  }
}

/** Header bell: a badge with the number of unread notices, and the unread ones in a popover. Everything else lives on the announcements page. */
export function NotificationBell() {
  const { t } = useI18n()
  const { items, dismiss, clearAll } = useAnnouncements()
  return (
    <Popover.Root>
      <Popover.Trigger
        render={
          <Button variant="ghost" shape="square" size="sm" aria-label={t('notif.title')} title={t('notif.title')} className="relative">
            <BellIcon size={18} weight={items.length ? 'fill' : 'regular'} />
            {items.length > 0 && (
              <span className="absolute -top-0.5 -right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-kumo-danger px-1 text-[10px] leading-none font-semibold text-white">
                {items.length > 9 ? '9+' : items.length}
              </span>
            )}
          </Button>
        }
      />
      <Popover.Content side="bottom" align="end" sideOffset={8} className="w-[min(24rem,calc(100vw-1.5rem))] p-3">
        {items.length === 0 ? (
          <div className="py-4 text-center text-sm text-kumo-subtle">
            <p>{t('notif.empty')}</p>
            <Link to="/announcements" className="mt-1 inline-block text-kumo-link hover:underline">{t('notif.viewAll')}</Link>
          </div>
        ) : (
          <>
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-kumo-strong">{t('notif.new')} ({items.length})</span>
              <Button size="sm" variant="ghost" onClick={clearAll}>{t('notif.clearAll')}</Button>
            </div>
            <div className="max-h-[60vh] space-y-2 overflow-y-auto overscroll-contain">
              {items.map((n) => (
                <AnnouncementBox key={n.id} severity={n.severity} title={n.title} body={n.body} onDismiss={n.dismissible ? () => dismiss(n) : undefined} />
              ))}
            </div>
            <div className="mt-2 border-t border-kumo-hairline pt-2 text-center">
              <Link to="/announcements" className="text-sm text-kumo-link hover:underline">{t('notif.viewAll')}</Link>
            </div>
          </>
        )}
      </Popover.Content>
    </Popover.Root>
  )
}
