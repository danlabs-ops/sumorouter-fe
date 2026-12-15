import { Badge, Button, Empty, InputArea, Pagination, Table, Tabs, Text } from '@cloudflare/kumo'
import { ArrowLeftIcon, ChatCircleTextIcon, HeadsetIcon, PaperPlaneRightIcon, UserIcon } from '@phosphor-icons/react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'
import type { Ticket, TicketDetail, TicketList, TicketPriority, TicketStatus } from '../lib/api'
import { formatDate, formatNumber, formatRelative } from '../lib/format'
import { ErrorBanner, Panel } from './ui'

export const TICKETS_PER_PAGE = 20
export const TICKET_FILTERS = ['active', 'open', 'answered', 'closed', 'all'] as const
export type TicketFilter = (typeof TICKET_FILTERS)[number]
export const MAX_TICKET_BODY = 10_000

const STATUS_VARIANT = { open: 'warning', answered: 'info', closed: 'secondary' } as const
const PRIORITY_VARIANT = { low: 'secondary', normal: 'outline', high: 'error' } as const

export function TicketStatusBadge({ status }: { status: TicketStatus }) {
  const { t } = useI18n()
  return <Badge variant={STATUS_VARIANT[status]}>{t(`tickets.status.${status}`)}</Badge>
}

export function TicketPriorityBadge({ priority }: { priority: TicketPriority }) {
  const { t } = useI18n()
  return <Badge variant={PRIORITY_VARIANT[priority]}>{t(`tickets.priority.${priority}`)}</Badge>
}

/** Status tabs over a ticket list, with counts. */
export function TicketFilterTabs({ value, onChange, counts }: { value: TicketFilter; onChange: (f: TicketFilter) => void; counts?: TicketList['counts'] }) {
  const { t } = useI18n()
  const n = (s: TicketStatus) => counts?.[s] ?? 0
  const count = (f: TicketFilter) =>
    f === 'active' ? n('open') + n('answered') : f === 'all' ? n('open') + n('answered') + n('closed') : n(f)
  return (
    <Tabs
      variant="underline"
      value={value}
      onValueChange={(v) => onChange(v as TicketFilter)}
      tabs={TICKET_FILTERS.map((f) => ({ value: f, label: `${t(`tickets.filter.${f}`)} (${formatNumber(count(f))})` }))}
    />
  )
}

/** A table of the signed-in user's tickets. */
export function TicketTable({ data, page, setPage, hrefFor, empty }: {
  data?: TicketList
  page: number
  setPage: (p: number) => void
  hrefFor: (t: Ticket) => string
  empty: ReactNode
}) {
  const { t } = useI18n()
  if (data && !data.items.length) return <>{empty}</>
  return (
    <>
      <div className="overflow-x-auto">
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.Head>{t('tickets.subject')}</Table.Head>
              <Table.Head>{t('tickets.status')}</Table.Head>
              <Table.Head>{t('tickets.priority')}</Table.Head>
              <Table.Head>{t('tickets.lastReply')}</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {data?.items.map((tk) => (
              <Table.Row key={tk.id}>
                <Table.Cell className="min-w-56">
                  <Link to={hrefFor(tk)} className="block hover:underline">
                    <span className="mr-2 font-mono text-xs text-kumo-subtle">#{tk.number}</span>
                    <span className="font-medium text-kumo-strong">{tk.subject}</span>
                  </Link>
                  <Text variant="secondary" size="xs">{t(`tickets.category.${tk.category}`)} · {t('tickets.messageCount', { n: tk.messages })}</Text>
                </Table.Cell>
                <Table.Cell><TicketStatusBadge status={tk.status} /></Table.Cell>
                <Table.Cell><TicketPriorityBadge priority={tk.priority} /></Table.Cell>
                <Table.Cell className="whitespace-nowrap" title={formatDate(tk.last_reply_at)}>
                  <Text size="sm">{formatRelative(tk.last_reply_at)}</Text>
                  {tk.last_reply_staff != null && (
                    <Text variant="secondary" size="xs">{t(tk.last_reply_staff ? 'tickets.bySupport' : 'tickets.byYou')}</Text>
                  )}
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      </div>
      {(data?.total ?? 0) > TICKETS_PER_PAGE && (
        <div className="flex justify-end px-5 py-3">
          <Pagination page={page} setPage={setPage} perPage={TICKETS_PER_PAGE} totalCount={data?.total ?? 0} />
        </div>
      )}
    </>
  )
}

export function NoTickets({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return <Empty size="sm" icon={<ChatCircleTextIcon size={32} />} title={title} description={description} contents={action} />
}

/** The conversation, oldest first. Your messages sit on the right, support's on the left. */
function Thread({ detail }: { detail: TicketDetail }) {
  const { t } = useI18n()
  return (
    <div className="space-y-4">
      {detail.messages.map((m) => {
        const mine = !m.is_staff
        const who = m.is_staff ? t('tickets.support') : t('tickets.you')
        return (
          <div key={m.id} className={`flex gap-3 ${mine ? 'flex-row-reverse' : ''}`}>
            <span className={`grid size-8 shrink-0 place-items-center rounded-full ${m.is_staff ? 'bg-kumo-brand text-white' : 'bg-kumo-tint text-kumo-strong'}`}>
              {m.is_staff ? <HeadsetIcon size={16} /> : <UserIcon size={16} />}
            </span>
            <div className={`min-w-0 max-w-[85%] space-y-1 ${mine ? 'items-end text-right' : ''}`}>
              <div className={`flex flex-wrap items-baseline gap-x-2 ${mine ? 'justify-end' : ''}`}>
                <Text bold size="sm">{who}</Text>
                <span className="text-xs text-kumo-subtle" title={formatDate(m.created_at)}>{formatRelative(m.created_at)}</span>
              </div>
              <div
                className={`whitespace-pre-wrap break-words rounded-xl border px-4 py-3 text-left text-sm ${
                  m.is_staff ? 'border-kumo-brand/30 bg-kumo-brand/5' : 'border-kumo-hairline bg-kumo-base'
                }`}
              >
                {m.body}
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** Ticket page body: header, conversation and reply box. */
export function TicketView({ detail, backTo, onReply, replyPending, replyError, actions, closedNote, replyExtra }: {
  detail: TicketDetail
  backTo: string
  onReply: (message: string, close?: boolean) => Promise<unknown>
  replyPending: boolean
  replyError: unknown
  /** Buttons beside the title (close, reopen, priority, ...). */
  actions?: ReactNode
  /** Shown above the reply box once the ticket is closed. */
  closedNote?: string
  /** Staff only: also offer "reply and close". */
  replyExtra?: boolean
}) {
  const { t } = useI18n()
  const [text, setText] = useState('')
  const tk = detail.ticket
  const send = (close?: boolean) => {
    if (!text.trim()) return
    onReply(text, close).then(() => setText(''), () => {})
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    send()
  }
  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Link to={backTo} className="inline-flex items-center gap-1 text-sm text-kumo-subtle hover:text-kumo-strong">
          <ArrowLeftIcon size={14} /> {t('tickets.back')}
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <Text variant="heading" size="lg" as="h1">
              <span className="mr-2 font-mono text-kumo-subtle">#{tk.number}</span>
              {tk.subject}
            </Text>
            <div className="flex flex-wrap items-center gap-2">
              <TicketStatusBadge status={tk.status} />
              <TicketPriorityBadge priority={tk.priority} />
              <Badge variant="outline">{t(`tickets.category.${tk.category}`)}</Badge>
              <Text variant="secondary" size="xs">
                {t('tickets.openedAt', { date: formatDate(tk.created_at) })}
              </Text>
            </div>
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      </div>

      <Thread detail={detail} />

      <Panel title={t('tickets.reply')}>
        <form onSubmit={submit} className="space-y-3">
          {tk.status === 'closed' && closedNote && <Text variant="secondary" size="sm">{closedNote}</Text>}
          <InputArea
            aria-label={t('tickets.reply')}
            placeholder={t('tickets.replyPlaceholder')}
            autoResize
            minRows={4}
            maxRows={14}
            maxLength={MAX_TICKET_BODY}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <ErrorBanner error={replyError} />
          <div className="flex flex-wrap justify-end gap-2">
            {replyExtra && tk.status !== 'closed' && (
              <Button type="button" variant="secondary" disabled={!text.trim() || replyPending} onClick={() => send(true)}>
                {t('tickets.replyAndClose')}
              </Button>
            )}
            <Button type="submit" variant="primary" icon={<PaperPlaneRightIcon />} loading={replyPending} disabled={!text.trim()}>
              {t('tickets.send')}
            </Button>
          </div>
        </form>
      </Panel>
    </div>
  )
}
