import { Button, Dialog, Empty, Input, InputArea, LayerCard, Loader, Select, Text } from '@cloudflare/kumo'
import { EnvelopeSimpleIcon, HeadsetIcon, PlusIcon, WhatsappLogoIcon, XCircleIcon } from '@phosphor-icons/react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  MAX_TICKET_BODY,
  NoTickets,
  TICKET_FILTERS,
  TICKETS_PER_PAGE,
  TicketFilterTabs,
  TicketTable,
  TicketView,
  type TicketFilter,
} from '../components/Tickets'
import { ConfirmButton, DIALOG_FIT, DialogShell, ErrorBanner, PageHeader, Panel, useToast } from '../components/ui'
import { useI18n } from '../i18n'
import { api, post, type TicketCategory, type TicketDetail, type TicketList, type TicketPriority } from '../lib/api'
import { useParam } from '../lib/searchParam'
import { supportQuery, whatsappLink } from '../lib/support'

function ContactCard({ icon, title, value, href, action }: { icon: ReactNode; title: string; value: string; href: string; action: string }) {
  return (
    <LayerCard>
      <LayerCard.Primary className="flex-row items-center gap-3 px-3 py-2.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-kumo-tint text-kumo-strong">{icon}</span>
        <div className="min-w-0 flex-1 leading-tight">
          <Text variant="secondary" size="xs">{title}</Text>
          <p className="truncate text-sm font-medium text-kumo-strong">{value}</p>
        </div>
        <a href={href} target="_blank" rel="noopener noreferrer" className="shrink-0">
          <Button variant="secondary" size="sm">{action}</Button>
        </a>
      </LayerCard.Primary>
    </LayerCard>
  )
}

const CATEGORIES: TicketCategory[] = ['general', 'billing', 'technical', 'account']
const PRIORITIES: TicketPriority[] = ['low', 'normal', 'high']

function NewTicketDialog() {
  const { t } = useI18n()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const blank = { subject: '', message: '', category: 'general' as TicketCategory, priority: 'normal' as TicketPriority }
  const [f, setF] = useState(blank)
  const create = useMutation({
    mutationFn: () => post<TicketDetail>('/support/tickets', f),
    onSuccess: (d) => {
      qc.invalidateQueries({ queryKey: ['my-tickets'] })
      qc.setQueryData(['my-ticket', d.ticket.id], d)
      setOpen(false)
      setF(blank)
      navigate(`/support/tickets/${d.ticket.id}`)
    },
  })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    create.mutate()
  }
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger render={<Button variant="primary" icon={<PlusIcon />}>{t('tickets.new')}</Button>} />
      <Dialog className={DIALOG_FIT} size="lg">
        <DialogShell
          title={t('tickets.new')}
          onSubmit={submit}
          footer={
            <>
              <Button type="button" variant="secondary" onClick={() => setOpen(false)}>{t('common.cancel')}</Button>
              <Button type="submit" variant="primary" loading={create.isPending}>{t('tickets.create')}</Button>
            </>
          }
        >
          <div className="space-y-4">
            <Input label={t('tickets.subject')} required maxLength={200} value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} placeholder={t('tickets.subjectPlaceholder')} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label={t('tickets.category')}
                className="w-full"
                value={f.category}
                onValueChange={(v) => setF({ ...f, category: v as TicketCategory })}
                items={CATEGORIES.map((c) => ({ value: c, label: t(`tickets.category.${c}`) }))}
              />
              <Select
                label={t('tickets.priority')}
                className="w-full"
                value={f.priority}
                onValueChange={(v) => setF({ ...f, priority: v as TicketPriority })}
                items={PRIORITIES.map((p) => ({ value: p, label: t(`tickets.priority.${p}`) }))}
              />
            </div>
            <InputArea
              label={t('tickets.message')}
              required
              autoResize
              minRows={6}
              maxRows={16}
              maxLength={MAX_TICKET_BODY}
              value={f.message}
              onChange={(e) => setF({ ...f, message: e.target.value })}
              placeholder={t('tickets.messagePlaceholder')}
            />
            <ErrorBanner error={create.error} />
          </div>
        </DialogShell>
      </Dialog>
    </Dialog.Root>
  )
}

function MyTickets() {
  const { t } = useI18n()
  const [filter, setFilter] = useParam<TicketFilter>('status', TICKET_FILTERS, 'active')
  const [page, setPage] = useState(1)
  const status = filter ?? 'active'
  const { data, error } = useQuery({
    queryKey: ['my-tickets', status, page],
    queryFn: () => api<TicketList>(`/support/tickets?status=${status}&limit=${TICKETS_PER_PAGE}&offset=${(page - 1) * TICKETS_PER_PAGE}`),
    placeholderData: keepPreviousData,
  })
  return (
    <Panel title={t('tickets.mine')} actions={<NewTicketDialog />} flush>
      <div className="px-5 pt-3">
        <TicketFilterTabs
          value={status}
          counts={data?.counts}
          onChange={(f) => {
            setFilter(f)
            setPage(1)
          }}
        />
      </div>
      <ErrorBanner error={error} />
      <TicketTable
        data={data}
        page={page}
        setPage={setPage}
        hrefFor={(tk) => `/support/tickets/${tk.id}`}
        empty={<NoTickets title={t('tickets.none')} description={t('tickets.noneDesc')} />}
      />
    </Panel>
  )
}

/** `/support`: how to reach support, and the user's tickets when tickets are on. */
export default function Support() {
  const { t } = useI18n()
  const { data, isLoading } = useQuery(supportQuery)
  if (isLoading || !data) return <div className="grid place-items-center py-24"><Loader /></div>
  if (!data.visible) {
    return (
      <>
        <PageHeader title={t('nav.support')} />
        <Panel><Empty icon={<HeadsetIcon size={40} />} title={t('support.off')} /></Panel>
      </>
    )
  }
  const hasContacts = !!(data.email || data.whatsapp)
  return (
    <>
      <PageHeader title={t('nav.support')} description={t(data.tickets_enabled ? 'support.subtitleTickets' : 'support.subtitle')} />
      <div className="space-y-6">
        {hasContacts && (
          <div className="grid gap-3 md:grid-cols-2">
            {data.email && (
              <ContactCard icon={<EnvelopeSimpleIcon size={18} />} title={t('support.email')} value={data.email} href={`mailto:${data.email}`} action={t('support.sendEmail')} />
            )}
            {data.whatsapp && (
              <ContactCard icon={<WhatsappLogoIcon size={18} />} title={t('support.whatsapp')} value={data.whatsapp} href={whatsappLink(data.whatsapp)} action={t('support.chat')} />
            )}
          </div>
        )}
        {data.tickets_enabled && <MyTickets />}
      </div>
    </>
  )
}

/** `/support/tickets/:id`: one of the user's tickets. */
export function SupportTicket() {
  const { t } = useI18n()
  const toast = useToast()
  const qc = useQueryClient()
  const id = useParams().id!
  const key = ['my-ticket', id]
  const { data, error, isLoading } = useQuery({ queryKey: key, queryFn: () => api<TicketDetail>(`/support/tickets/${id}`) })
  const onSaved = (d: TicketDetail) => {
    qc.setQueryData(key, d)
    qc.invalidateQueries({ queryKey: ['my-tickets'] })
  }
  const reply = useMutation({ mutationFn: (message: string) => post<TicketDetail>(`/support/tickets/${id}/messages`, { message }), onSuccess: onSaved })
  const close = useMutation({
    mutationFn: () => post<TicketDetail>(`/support/tickets/${id}/close`, {}),
    onSuccess: (d) => {
      onSaved(d)
      toast.success(t('tickets.closedToast'))
    },
    onError: toast.error,
  })
  if (isLoading) return <div className="grid place-items-center py-24"><Loader /></div>
  if (error || !data) return <ErrorBanner error={error ?? t('common.error')} />
  return (
    <TicketView
      detail={data}
      backTo="/support"
      onReply={(m) => reply.mutateAsync(m)}
      replyPending={reply.isPending}
      replyError={reply.error}
      closedNote={t('tickets.closedNoteUser')}
      actions={
        data.ticket.status !== 'closed' && (
          <ConfirmButton
            title={t('tickets.closeTitle')}
            description={t('tickets.closeDesc')}
            confirmLabel={t('tickets.close')}
            onConfirm={() => close.mutate()}
            icon={<XCircleIcon />}
            variant="secondary"
            confirmVariant="primary"
          >
            {t('tickets.close')}
          </ConfirmButton>
        )
      }
    />
  )
}
