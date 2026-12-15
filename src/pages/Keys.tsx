import { Badge, Banner, Button, Checkbox, ClipboardText, Dialog, Empty, Input, LayerCard, Meter, Pagination, Select, Switch, Table, Text, Tooltip } from '@cloudflare/kumo'
import { ArrowsClockwiseIcon, CaretDownIcon, CheckCircleIcon, KeyIcon, MagnifyingGlassIcon, PencilSimpleIcon, PlusIcon, ShieldCheckIcon, TrashIcon } from '@phosphor-icons/react'
import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { useState, type FormEvent, type ReactElement } from 'react'
import { ConfirmButton, DIALOG_FIT, DialogShell, ErrorBanner, isImplicitDismiss, PageHeader, Panel, useToast } from '../components/ui'
import { useI18n } from '../i18n'
import { api, del, post, put, type ApiKey, type BudgetPeriod, type KeyPage, type PublicModel } from '../lib/api'
import { costToCredit, currencyCode, formatDate, formatPricePerM, formatRelative, formatUsd, nanoToUsd, usdToNano } from '../lib/format'
import { useModels } from './Models'

/** Form state shared by create and edit. */
interface KeyForm {
  name: string
  /** In the deployment currency; empty = no limit. */
  limit: string
  restrict: boolean
  models: string[]
  period: BudgetPeriod | 'none'
  /** `keep` leaves an existing expiry as is; otherwise days from now, or never. */
  expiry: 'keep' | 'never' | '7' | '30' | '90' | '365'
  /** One IP or CIDR range per line. */
  ips: string
  rpm: string
  parallel: string
  redact: boolean
}

const EXPIRY_DAYS = ['7', '30', '90', '365'] as const

const toForm = (k?: ApiKey): KeyForm => ({
  name: k?.name ?? '',
  limit: k?.credit_limit_nano != null ? String(nanoToUsd(k.credit_limit_nano)) : '',
  restrict: !!k?.allowed_models?.length,
  models: k?.allowed_models ?? [],
  period: k?.budget_period ?? 'none',
  expiry: k?.expires_at ? 'keep' : 'never',
  ips: k?.allowed_ips?.join('\n') ?? '',
  rpm: k?.rpm_limit != null ? String(k.rpm_limit) : '',
  parallel: k?.max_parallel != null ? String(k.max_parallel) : '',
  redact: k?.redact_secrets ?? false,
})

const DAY_MS = 86_400_000

const toPayload = (f: KeyForm, k?: ApiKey) => ({
  name: f.name,
  credit_limit_nano: f.limit === '' ? null : usdToNano(Number(f.limit)),
  allowed_models: f.restrict ? f.models : null,
  budget_period: f.limit === '' || f.period === 'none' ? null : f.period,
  expires_at:
    f.expiry === 'keep' ? (k?.expires_at ?? null) : f.expiry === 'never' ? null : new Date(Date.now() + Number(f.expiry) * DAY_MS).toISOString(),
  allowed_ips: f.ips.split(/[\s,]+/).filter(Boolean),
  rpm_limit: f.rpm === '' ? null : Number(f.rpm),
  max_parallel: f.parallel === '' ? null : Number(f.parallel),
  redact_secrets: f.redact,
})

const isExpired = (k: ApiKey) => !!k.expires_at && new Date(k.expires_at).getTime() <= Date.now()

/** Policy badges next to a key's name: expiry, IP restriction, secret masking. */
function KeyBadges({ k }: { k: ApiKey }) {
  const { t } = useI18n()
  const soon = !!k.expires_at && new Date(k.expires_at).getTime() - Date.now() < 7 * DAY_MS
  if (!k.expires_at && !k.allowed_ips?.length && !k.redact_secrets) return null
  return (
    <span className="inline-flex flex-wrap gap-1">
      {k.expires_at &&
        (isExpired(k) ? (
          <Badge variant="destructive">{t('keys.expired')}</Badge>
        ) : (
          <Badge variant={soon ? 'warning' : 'outline'}>{t('keys.expiresOn', { date: formatDate(k.expires_at) })}</Badge>
        ))}
      {!!k.allowed_ips?.length && <Badge variant="outline">{t('keys.ipRestricted')}</Badge>}
      {k.redact_secrets && <Badge variant="outline">{t('keys.redacts')}</Badge>}
    </span>
  )
}

/** Average of input and output price at or below this counts as a budget model ($1 per 1M tokens). */
const BUDGET_AVG_NANO = 1_000_000_000

/**
 * Checklist of models with vendor chips, search and quick actions. Slugs no
 * longer in the catalog stay listed so they can still be unticked.
 */
export function ModelChecklist({ value, onChange }: { value: string[]; onChange: (slugs: string[]) => void }) {
  const { t } = useI18n()
  const { data: catalog = [] } = useModels()
  const [vendor, setVendor] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const selected = new Set(value)
  const known = new Set(catalog.map((m) => m.slug))
  const stale: PublicModel[] = value.filter((s) => !known.has(s)).map((slug) => ({
    slug, name: slug, description: '', owned_by: '', context_length: 0, prompt_price_nano: 0, completion_price_nano: 0, cache_read_price_nano: null, supports_reasoning: false, supports_vision: false, mode: 'chat',
  }))
  const models = [...catalog, ...stale]
  const vendors = [...new Set(catalog.map((m) => m.owned_by).filter(Boolean))].sort()
  const visible = models.filter(
    (m) => (!vendor || m.owned_by === vendor) && `${m.name} ${m.slug} ${m.owned_by}`.toLowerCase().includes(q.trim().toLowerCase()),
  )
  const toggle = (slug: string) => onChange(selected.has(slug) ? value.filter((s) => s !== slug) : [...value, slug])
  const add = (slugs: string[]) => onChange([...new Set([...value, ...slugs])])
  const budget = catalog.filter((m) => (m.prompt_price_nano + m.completion_price_nano) / 2 <= costToCredit(BUDGET_AVG_NANO)).map((m) => m.slug)

  const chip = (label: string, active: boolean, onClick: () => void) => (
    <button
      key={label}
      type="button"
      onClick={onClick}
      className={`rounded-full border px-3 py-1 text-xs transition ${
        active ? 'border-kumo-brand/40 bg-kumo-brand/10 font-medium text-kumo-brand' : 'border-kumo-line text-kumo-default hover:bg-kumo-tint'
      }`}
    >
      {label}
    </button>
  )

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Tooltip content={t('keys.budgetHint', { amount: formatUsd(costToCredit(BUDGET_AVG_NANO)) })} render={<Button type="button" size="sm" onClick={() => add(budget)} disabled={budget.length === 0}>{t('keys.budgetModels')}</Button>} />
        <Button type="button" size="sm" onClick={() => add(visible.map((m) => m.slug))} disabled={visible.length === 0}>{t('keys.selectVisible')}</Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => onChange([])} disabled={value.length === 0}>{t('keys.clearSelection')}</Button>
      </div>
      {vendors.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {chip(t('keys.vendorAll'), vendor === null, () => setVendor(null))}
          {vendors.map((v) => chip(v, vendor === v, () => setVendor(vendor === v ? null : v)))}
        </div>
      )}
      <div className="relative">
        <MagnifyingGlassIcon className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-kumo-subtle" />
        <Input aria-label={t('keys.filterModels')} placeholder={t('keys.filterModels')} value={q} onChange={(e) => setQ(e.target.value)} className="w-full pl-9" />
      </div>
      <div className="max-h-[45dvh] divide-y divide-kumo-hairline overflow-y-auto overscroll-contain rounded-lg border border-kumo-hairline sm:max-h-72">
        {visible.length === 0 ? (
          <div className="p-4 text-center"><Text variant="secondary" size="sm">{t('pg.noModelMatch')}</Text></div>
        ) : (
          visible.map((m) => (
            <label key={m.slug} className="flex cursor-pointer items-start gap-3 px-3 py-2.5 hover:bg-kumo-tint">
              <Checkbox checked={selected.has(m.slug)} onCheckedChange={() => toggle(m.slug)} aria-label={m.name} className="mt-0.5" />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2">
                  <span className="truncate text-sm font-medium text-kumo-strong">{m.name}</span>
                  {m.owned_by && <span className="text-xs text-kumo-subtle">{m.owned_by}</span>}
                </div>
                {known.has(m.slug) && (
                  <span className="font-mono text-xs text-kumo-subtle">
                    in {formatPricePerM(m.prompt_price_nano)} · out {formatPricePerM(m.completion_price_nano)}
                  </span>
                )}
              </div>
            </label>
          ))
        )}
      </div>
      <Text variant="secondary" size="xs">{t('keys.selectedCount', { n: value.length })}</Text>
    </div>
  )
}

const OWN_KEYS: QueryKey[] = [['keys']]

/** Five ideas for a new key's name; the first three that aren't taken yet are offered. */
const NAME_SUGGESTIONS = ['production', 'development', 'staging', 'testing', 'personal'] as const
const SUGGESTIONS_SHOWN = 3

/** The names already in use (lower case), from a key list in any of the shapes the server may answer with. */
function takenNames(res: unknown): Set<string> {
  const box = res as { items?: unknown; data?: unknown } | null
  const list = Array.isArray(res) ? res : Array.isArray(box?.items) ? box.items : Array.isArray(box?.data) ? box.data : []
  return new Set(list.map((k: { name?: unknown } | null) => String(k?.name ?? '').trim().toLowerCase()))
}

/**
 * Create or edit a key. Admins reuse it for another user's keys by passing
 * `basePath` (e.g. `/admin/users/{id}/keys`), the queries to refresh, and the
 * owner's email for the title.
 */
export function KeyDialog({ apiKey, trigger, basePath = '/keys', invalidate = OWN_KEYS, owner }: {
  apiKey?: ApiKey
  trigger: ReactElement
  basePath?: string
  invalidate?: QueryKey[]
  owner?: string
}) {
  const { t } = useI18n()
  const toast = useToast()
  const qc = useQueryClient()
  const editing = !!apiKey
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState<KeyForm>(toForm(apiKey))
  const [created, setCreated] = useState<string | null>(null)
  const set = <K extends keyof KeyForm>(k: K, v: KeyForm[K]) => setForm((f) => ({ ...f, [k]: v }))

  // Names already used, so a suggestion that is taken gives way to the next one. If the list can't be read, nothing is filtered out.
  const { data: existing } = useQuery({
    queryKey: ['key-names', basePath],
    queryFn: () => api<unknown>(`${basePath}?limit=100&offset=0`),
    enabled: open && !editing && !created,
    retry: false,
  })
  const taken = takenNames(existing)
  const suggestions = NAME_SUGGESTIONS.filter((n) => !taken.has(n)).slice(0, SUGGESTIONS_SHOWN)

  const save = useMutation({
    // Create returns the full key once; update returns the key view.
    mutationFn: (): Promise<{ key?: string }> =>
      editing ? put<{ key?: string }>(`${basePath}/${apiKey.id}`, toPayload(form, apiKey)) : post<{ key: string }>(basePath, toPayload(form)),
    onSuccess: (res) => {
      if (res.key) {
        // Refresh the lists only once the dialog closes: the first key swaps the
        // empty state (which hosts this dialog) for the list, unmounting it
        // before the secret could be copied.
        setCreated(res.key)
      } else {
        for (const queryKey of invalidate) qc.invalidateQueries({ queryKey })
        toast.success(t('keys.updated'))
        setOpen(false)
      }
    },
  })

  const onOpenChange = (next: boolean) => {
    setOpen(next)
    if (next) setForm(toForm(apiKey))
    else {
      // Forget the plaintext key once the dialog closes, then show the new key in the lists.
      if (created) for (const queryKey of invalidate) qc.invalidateQueries({ queryKey })
      setCreated(null)
      save.reset()
    }
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    save.mutate()
  }
  const missingModels = form.restrict && form.models.length === 0

  return (
    <Dialog.Root
      open={open}
      disablePointerDismissal={!!created}
      onOpenChange={(next, details) => !(created && !next && isImplicitDismiss(details)) && onOpenChange(next)}
    >
      <Dialog.Trigger render={trigger} />
      <Dialog className={DIALOG_FIT} size="lg">
        {created ? (
          <DialogShell
            title={t('keys.createdTitle')}
            footer={<Button variant="primary" onClick={() => onOpenChange(false)}>{t('keys.done')}</Button>}
          >
            <div className="space-y-4">
              <Banner variant="alert" icon={<CheckCircleIcon weight="fill" />} title={t('keys.copyNowTitle')} description={t(owner ? 'adminKeys.copyNowDesc' : 'keys.copyNowDesc')} />
              <ClipboardText text={created} size="base" />
            </div>
          </DialogShell>
        ) : (
          <DialogShell
            title={owner ? t(editing ? 'adminKeys.editTitle' : 'adminKeys.createTitle', { email: owner }) : t(editing ? 'keys.editTitle' : 'keys.create')}
            onSubmit={submit}
            footer={
              <>
                <Button variant="secondary" type="button" onClick={() => onOpenChange(false)}>{t('common.cancel')}</Button>
                <Button variant="primary" type="submit" loading={save.isPending} disabled={missingModels}>
                  {t(editing ? 'common.save' : 'keys.submit')}
                </Button>
              </>
            }
          >
          <div className="space-y-5">
            {owner && <Banner variant="default" description={t('adminKeys.notice', { email: owner })} />}
            <div className="space-y-2">
              <Input label={t('keys.name')} placeholder={t('keys.namePlaceholder')} required value={form.name} onChange={(e) => set('name', e.target.value)} />
              {!editing && suggestions.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-kumo-subtle">{t('keys.suggestions')}</span>
                  {suggestions.map((n) => (
                    <Button key={n} type="button" size="sm" variant={form.name.trim().toLowerCase() === n ? 'primary' : 'secondary'} onClick={() => set('name', n)}>{n}</Button>
                  ))}
                </div>
              )}
            </div>
            <Input
              label={t('keys.limit', { cur: currencyCode() })}
              required={false}
              type="number"
              min="0"
              step="0.01"
              placeholder={t('keys.unlimited')}
              value={form.limit}
              onChange={(e) => set('limit', e.target.value)}
              description={t('keys.limitHint')}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label={t('keys.period')}
                className="w-full"
                value={form.limit === '' ? 'none' : form.period}
                disabled={form.limit === ''}
                onValueChange={(v) => set('period', v as KeyForm['period'])}
                items={{ none: t('keys.periodNone'), daily: t('keys.periodDaily'), weekly: t('keys.periodWeekly'), monthly: t('keys.periodMonthly') }}
                description={t('keys.periodHint')}
              />
              <Select
                label={t('keys.expiry')}
                className="w-full"
                value={form.expiry}
                onValueChange={(v) => set('expiry', v as KeyForm['expiry'])}
                items={{
                  ...(apiKey?.expires_at ? { keep: t('keys.expiryKeep', { date: formatDate(apiKey.expires_at) }) } : {}),
                  never: t('keys.expiryNever'),
                  ...Object.fromEntries(EXPIRY_DAYS.map((d) => [d, t('keys.expiryDays', { n: d })])),
                }}
                description={t('keys.expiryHint')}
              />
            </div>
            <div className="space-y-3 rounded-lg border border-kumo-hairline p-3">
              <Switch label={t('keys.restrictModels')} checked={form.restrict} onCheckedChange={(v: boolean) => set('restrict', v)} />
              <Text variant="secondary" size="xs">{t('keys.restrictModelsHint')}</Text>
              {form.restrict && <ModelChecklist value={form.models} onChange={(m) => set('models', m)} />}
              {missingModels && <Text variant="error" size="xs">{t('keys.noModelsSelected')}</Text>}
            </div>
            <SecuritySection form={form} set={set} />
            <ErrorBanner error={save.error} />
          </div>
          </DialogShell>
        )}
      </Dialog>
    </Dialog.Root>
  )
}

/** Advanced controls, folded away unless one is in use. */
function SecuritySection({ form, set }: { form: KeyForm; set: <K extends keyof KeyForm>(k: K, v: KeyForm[K]) => void }) {
  const { t } = useI18n()
  const inUse = form.ips.trim() !== '' || form.rpm !== '' || form.parallel !== '' || form.redact
  const [open, setOpen] = useState(inUse)
  return (
    <div className="rounded-lg border border-kumo-hairline">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center gap-2 px-3 py-2.5 text-left" aria-expanded={open}>
        <ShieldCheckIcon size={18} className="text-kumo-subtle" />
        <span className="flex-1 text-sm font-medium text-kumo-strong">{t('keys.security')}</span>
        {inUse && !open && <Badge variant="secondary">{t('keys.securityOn')}</Badge>}
        <CaretDownIcon size={14} className={`text-kumo-subtle transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="space-y-4 border-t border-kumo-hairline p-3">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label={t('keys.rpm')} type="number" min="1" step="1" placeholder={t('keys.rpmDefault')} value={form.rpm} onChange={(e) => set('rpm', e.target.value)} description={t('keys.rpmHint')} />
            <Input label={t('keys.parallel')} type="number" min="1" step="1" placeholder={t('keys.parallelDefault')} value={form.parallel} onChange={(e) => set('parallel', e.target.value)} description={t('keys.parallelHint')} />
          </div>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-kumo-strong">{t('keys.ips')}</span>
            <textarea
              rows={3}
              value={form.ips}
              onChange={(e) => set('ips', e.target.value)}
              placeholder={'203.0.113.10\n10.0.0.0/8'}
              className="w-full rounded-lg border border-kumo-line bg-kumo-base px-3 py-2 font-mono text-sm text-kumo-default outline-none focus:border-kumo-brand"
            />
            <Text variant="secondary" size="xs">{t('keys.ipsHint')}</Text>
          </label>
          <div className="space-y-1">
            <Switch label={t('keys.redact')} checked={form.redact} onCheckedChange={(v: boolean) => set('redact', v)} />
            <Text variant="secondary" size="xs">{t('keys.redactHint')}</Text>
          </div>
        </div>
      )}
    </div>
  )
}

/** Rotates the secret; the old one stops working and the new one is shown once. */
function RegenerateButton({ k, compact }: { k: ApiKey; compact?: boolean }) {
  const { t } = useI18n()
  const qc = useQueryClient()
  const toast = useToast()
  const [key, setKey] = useState<string | null>(null)
  const regen = useMutation({
    mutationFn: () => post<{ key: string }>(`/keys/${k.id}/regenerate`, {}),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['keys'] })
      setKey(res.key)
    },
    onError: toast.error,
  })
  return (
    <>
      <ConfirmButton
        variant="secondary"
        icon={<ArrowsClockwiseIcon />}
        title={t('keys.regenTitle')}
        description={t('keys.regenDesc', { name: k.name })}
        confirmLabel={t('keys.regenConfirm')}
        onConfirm={() => regen.mutate()}
      >
        {compact ? undefined : t('keys.regen')}
      </ConfirmButton>
      <Dialog.Root open={key !== null} disablePointerDismissal onOpenChange={(o, details) => !o && !isImplicitDismiss(details) && setKey(null)}>
        <Dialog className={DIALOG_FIT} size="lg">
          <DialogShell title={t('keys.regenDone')} footer={<Button variant="primary" onClick={() => setKey(null)}>{t('keys.done')}</Button>}>
            <div className="space-y-4">
              <Banner variant="alert" icon={<CheckCircleIcon weight="fill" />} title={t('keys.copyNowTitle')} description={t('keys.copyNowDesc')} />
              {key && <ClipboardText text={key} size="base" />}
            </div>
          </DialogShell>
        </Dialog>
      </Dialog.Root>
    </>
  )
}

function LimitCell({ k }: { k: ApiKey }) {
  const { t } = useI18n()
  if (k.credit_limit_nano == null) {
    return (
      <div>
        <Text size="sm">{t('keys.unlimited')}</Text>
        <Text variant="secondary" size="xs">{t('keys.used', { amount: formatUsd(k.usage_nano) })}</Text>
      </div>
    )
  }
  return (
    <Meter
      label={formatUsd(k.usage_nano)}
      customValue={t('keys.of', { amount: formatUsd(k.credit_limit_nano) })}
      value={k.usage_nano}
      max={Math.max(k.credit_limit_nano, 1)}
      showValue
    />
  )
}

function ModelsCell({ k }: { k: ApiKey }) {
  const { t } = useI18n()
  const { data: models = [] } = useModels()
  if (!k.allowed_models?.length) return <Badge variant="outline">{t('keys.allModels')}</Badge>
  const names = new Map(models.map((m) => [m.slug, m.name]))
  const shown = k.allowed_models.slice(0, 2)
  return (
    <div className="flex flex-wrap gap-1">
      {shown.map((s) => <Badge key={s} variant="secondary">{names.get(s) ?? s}</Badge>)}
      {k.allowed_models.length > 2 && <Badge variant="neutral">{t('keys.moreModels', { n: k.allowed_models.length - 2 })}</Badge>}
    </div>
  )
}

function KeyActions({ k, onRevoke, compact }: { k: ApiKey; onRevoke: () => void; compact?: boolean }) {
  const { t } = useI18n()
  return (
    <div className="flex justify-end gap-1">
      <KeyDialog apiKey={k} trigger={<Button size="sm" variant="secondary" icon={<PencilSimpleIcon />}>{t('common.edit')}</Button>} />
      <RegenerateButton k={k} compact={compact} />
      <ConfirmButton
        icon={<TrashIcon />}
        title={t('keys.revokeTitle')}
        description={t('keys.revokeDesc', { name: k.name })}
        confirmLabel={t('keys.revokeConfirm')}
        onConfirm={onRevoke}
      >
        {compact ? undefined : t('keys.revoke')}
      </ConfirmButton>
    </div>
  )
}

/** Mobile row: name and actions, then prefix · models · last used, then spend against the limit. */
function CompactKeyRow({ k, onRevoke }: { k: ApiKey; onRevoke: () => void }) {
  const { t } = useI18n()
  const limit = k.credit_limit_nano
  const pct = limit ? Math.min(100, (k.usage_nano / Math.max(limit, 1)) * 100) : 0
  const models = k.allowed_models?.length ? t(k.allowed_models.length === 1 ? 'keys.oneModel' : 'keys.nModels', { n: k.allowed_models.length }) : t('keys.allModels')
  return (
    <div className="space-y-1.5 px-4 py-3">
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 truncate font-medium text-kumo-strong">{k.name}</span>
        <KeyActions k={k} onRevoke={onRevoke} compact />
      </div>
      <KeyBadges k={k} />
      <div className="flex min-w-0 items-center gap-1.5 text-xs whitespace-nowrap text-kumo-subtle">
        <span className="font-mono">{k.key_prefix}</span>
        <span>·</span>
        <span className="truncate">{models}</span>
        <span>·</span>
        <span className="shrink-0">{k.last_used_at ? formatRelative(k.last_used_at) : t('keys.never')}</span>
      </div>
      <div className="flex items-center gap-2 font-mono text-xs">
        <span className="text-kumo-strong">{formatUsd(k.usage_nano)}</span>
        {limit != null ? (
          <>
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-kumo-tint">
              <span className={`block h-full rounded-full ${pct >= 90 ? 'bg-kumo-danger' : 'bg-kumo-brand'}`} style={{ width: `${pct}%` }} />
            </span>
            <span className="text-kumo-subtle">{formatUsd(limit)}</span>
          </>
        ) : (
          <span className="text-kumo-subtle">/ {t('keys.unlimited')}</span>
        )}
      </div>
    </div>
  )
}

const KEYS_PER_PAGE = 10

export default function Keys() {
  const qc = useQueryClient()
  const { t } = useI18n()
  const toast = useToast()
  const [page, setPage] = useState(1)
  const { data, isLoading } = useQuery({
    queryKey: ['keys', 'page', page],
    queryFn: () => api<KeyPage>(`/keys?limit=${KEYS_PER_PAGE}&offset=${(page - 1) * KEYS_PER_PAGE}`),
    placeholderData: keepPreviousData,
  })
  const keys = data?.items ?? []
  const total = data?.total ?? 0
  // Revoking the last key on a page leaves it empty; step back to the previous one.
  if (data && keys.length === 0 && page > 1) setPage(page - 1)

  const revoke = useMutation({
    mutationFn: (id: string) => del(`/keys/${id}`),
    onSuccess: () => {
      toast.success(t('keys.revokedToast'))
      qc.invalidateQueries({ queryKey: ['keys'] })
    },
    onError: toast.error,
  })
  const createButton = <Button variant="primary" icon={<PlusIcon />}>{t('keys.create')}</Button>

  return (
    <>
      <PageHeader title={t('nav.apiKeys')} description={t('keys.subtitle')} actions={<KeyDialog trigger={createButton} />} />
      {!isLoading && keys.length === 0 ? (
        <Panel>
          <Empty icon={<KeyIcon size={40} />} title={t('keys.emptyTitle')} description={t('keys.emptyDesc')} contents={<KeyDialog trigger={createButton} />} />
        </Panel>
      ) : (
        <>
          {/* Mobile: one dense row per key in a single list. */}
          <LayerCard className="md:hidden">
            <LayerCard.Primary className="divide-y divide-kumo-hairline p-0">
              {keys.map((k) => (
                <CompactKeyRow key={k.id} k={k} onRevoke={() => revoke.mutate(k.id)} />
              ))}
            </LayerCard.Primary>
          </LayerCard>

          {/* Desktop: table. */}
          <Panel flush className="hidden md:block">
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head>{t('col.name')}</Table.Head>
                  <Table.Head>{t('keys.limitCol')}</Table.Head>
                  <Table.Head>{t('keys.modelsCol')}</Table.Head>
                  <Table.Head>{t('col.lastUsed')}</Table.Head>
                  <Table.Head />
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {keys.map((k) => (
                  <Table.Row key={k.id}>
                    <Table.Cell>
                      <Text bold>{k.name}</Text>
                      <Text variant="mono-secondary">{k.key_prefix}</Text>
                      <KeyBadges k={k} />
                    </Table.Cell>
                    <Table.Cell className="min-w-48"><LimitCell k={k} /></Table.Cell>
                    <Table.Cell><ModelsCell k={k} /></Table.Cell>
                    <Table.Cell>
                      <Text variant="secondary" size="sm">{k.last_used_at ? formatDate(k.last_used_at) : t('keys.never')}</Text>
                    </Table.Cell>
                    <Table.Cell><KeyActions k={k} onRevoke={() => revoke.mutate(k.id)} /></Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          </Panel>

          {total > KEYS_PER_PAGE && (
            <div className="mt-4 flex justify-center sm:justify-end">
              <Pagination page={page} setPage={setPage} perPage={KEYS_PER_PAGE} totalCount={total} />
            </div>
          )}
        </>
      )}
    </>
  )
}
