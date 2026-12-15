import { Button, Empty } from '@cloudflare/kumo'
import { MegaphoneIcon } from '@phosphor-icons/react'
import { AnnouncementBox, useAnnouncements } from '../components/Announcements'
import { PageHeader } from '../components/ui'
import { useI18n } from '../i18n'
import { formatRelative } from '../lib/format'

/**
 * The notices the admins have up right now, to read at any time. Read-only on purpose: nothing here can be
 * dismissed or deleted. "Mark all as read" only clears the unread badge in this browser.
 */
export default function Announcements() {
  const { t } = useI18n()
  const { items, live, isRead, clearAll } = useAnnouncements()

  // Only what the server lists right now, newest first; the ones already read go below the unread ones.
  const sorted = [...live].sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at) || 0)
  const unread = sorted.filter((n) => !isRead(n.id))
  const read = sorted.filter((n) => isRead(n.id))
  const all = sorted

  const renderGroup = (list: typeof sorted, title: string | null) =>
    list.length === 0 ? null : (
      <section className="space-y-3">
        {title && <h2 className="text-sm font-semibold text-kumo-strong">{title} ({list.length})</h2>}
        {list.map((n) => (
          <AnnouncementBox
            key={n.id}
            severity={n.severity}
            title={n.title}
            body={n.body}
            muted={isRead(n.id)}
            meta={`${formatRelative(n.starts_at)} · ${t(isRead(n.id) ? 'announcements.read' : 'announcements.unread')}`}
          />
        ))}
      </section>
    )

  return (
    <>
      <PageHeader
        title={t('announcements.title')}
        description={t('announcements.subtitle')}
        actions={
          items.length > 0 ? (
            <Button size="sm" onClick={clearAll}>{t('announcements.markAllRead')}</Button>
          ) : undefined
        }
      />
      {all.length === 0 ? (
        <Empty icon={<MegaphoneIcon size={32} />} title={t('announcements.empty')} />
      ) : (
        <div className="space-y-6">
          {renderGroup(unread, read.length > 0 ? t('announcements.groupUnread') : null)}
          {renderGroup(read, unread.length > 0 ? t('announcements.groupRead') : null)}
          <p className="text-xs text-kumo-subtle">{t('announcements.note')}</p>
        </div>
      )}
    </>
  )
}
