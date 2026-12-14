import { Button, Popover } from '@cloudflare/kumo'
import { BellIcon, CheckCircleIcon, InfoIcon, WarningCircleIcon, WarningIcon, XIcon } from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type ComponentType, type ReactNode } from 'react'
import { useI18n } from '../i18n'
import { api, post, type LiveAnnouncement, type Severity } from '../lib/api'
import { useAuth } from '../lib/auth'
import { formatRelative } from '../lib/format'
import { markCleared, recordSeen, useNotificationStore } from '../lib/notifications'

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
  const { box, icon: Icon } = SEVERITY_STYLE[severity]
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
 * Notices from the admins, shared by the home page and the bell.
 * `items` are the ones not cleared yet; `history` is everything this browser has seen.
 * Clearing marks a notice read here and, when the server allows, dismisses it there too.
 * No server change: the history lives in this browser's storage.
 */
export function useAnnouncements() {
  const qc = useQueryClient()
  const { me } = useAuth()
  const userId = me?.id
  const { data } = useQuery({
    queryKey: ['announcements'],
    queryFn: () => api<LiveAnnouncement[]>('/me/announcements'),
    refetchInterval: 5 * 60_000,
  })
  const store = useNotificationStore(userId)

  // Remember each notice the moment it first arrives, before the user can dismiss it.
  useEffect(() => {
    if (data) recordSeen(userId, data)
  }, [data, userId])

  const dismissOnServer = useMutation({
    mutationFn: (id: string) => post(`/me/announcements/${id}/dismiss`, {}),
    onMutate: (id) => qc.setQueryData<LiveAnnouncement[]>(['announcements'], (old) => old?.filter((a) => a.id !== id)),
    onError: () => qc.invalidateQueries({ queryKey: ['announcements'] }),
  })

  const cleared = new Set(store.cleared)
  const items = (data ?? []).filter((a) => !cleared.has(a.id))

  const clear = (list: LiveAnnouncement[]) => {
    if (!list.length) return
    markCleared(userId, list.map((a) => a.id))
    // A notice the server won't let us dismiss is just hidden here.
    list.filter((a) => a.dismissible).forEach((a) => dismissOnServer.mutate(a.id))
  }

  return {
    items,
    history: store.entries,
    isCleared: (id: string) => cleared.has(id) || !(data ?? []).some((a) => a.id === id),
    dismiss: (a: LiveAnnouncement) => clear([a]),
    clearAll: () => clear(items),
  }
}

/** Header bell: a badge with the number of unread notices, and the notices (and their history) in a popover. */
export function NotificationBell() {
  const { t } = useI18n()
  const { items, history, isCleared, dismiss, clearAll } = useAnnouncements()
  const [tab, setTab] = useState<'new' | 'history'>('new')
  const tabClass = (on: boolean) =>
    `rounded-md px-2.5 py-1 text-xs font-medium ${on ? 'bg-kumo-tint text-kumo-strong' : 'text-kumo-subtle hover:text-kumo-default'}`
  return (
    <Popover.Root onOpenChange={(open) => open && setTab('new')}>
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
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex gap-1" role="tablist" aria-label={t('notif.title')}>
            <button type="button" role="tab" aria-selected={tab === 'new'} className={tabClass(tab === 'new')} onClick={() => setTab('new')}>
              {t('notif.new')}{items.length > 0 ? ` (${items.length})` : ''}
            </button>
            <button type="button" role="tab" aria-selected={tab === 'history'} className={tabClass(tab === 'history')} onClick={() => setTab('history')}>
              {t('notif.history')}
            </button>
          </div>
          {tab === 'new' && items.length > 0 && (
            <Button size="sm" variant="ghost" onClick={clearAll}>{t('notif.clearAll')}</Button>
          )}
        </div>

        {tab === 'new' ? (
          items.length === 0 ? (
            <div className="py-4 text-center text-sm text-kumo-subtle">
              <p>{t('notif.empty')}</p>
              {history.length > 0 && (
                <button type="button" className="mt-1 text-kumo-link hover:underline" onClick={() => setTab('history')}>{t('notif.viewHistory')}</button>
              )}
            </div>
          ) : (
            <div className="max-h-[60vh] space-y-2 overflow-y-auto">
              {items.map((n) => (
                <AnnouncementBox key={n.id} severity={n.severity} title={n.title} body={n.body} onDismiss={n.dismissible ? () => dismiss(n) : undefined} />
              ))}
            </div>
          )
        ) : history.length === 0 ? (
          <p className="py-4 text-center text-sm text-kumo-subtle">{t('notif.historyEmpty')}</p>
        ) : (
          <>
            <div className="max-h-[60vh] space-y-2 overflow-y-auto">
              {history.map((n) => (
                <AnnouncementBox
                  key={n.id}
                  severity={n.severity}
                  title={n.title}
                  body={n.body}
                  muted={isCleared(n.id)}
                  meta={`${formatRelative(n.seen_at)}${isCleared(n.id) ? ` · ${t('notif.read')}` : ''}`}
                />
              ))}
            </div>
            <p className="mt-2 text-xs text-kumo-subtle">{t('notif.historyNote')}</p>
          </>
        )}
      </Popover.Content>
    </Popover.Root>
  )
}
