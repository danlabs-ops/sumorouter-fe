import { nameOf } from '../lib/displayName'
import { Badge, Banner, Button, Dialog, Empty, Input, LayerCard, LinkButton, Pagination, Table, Tabs, Text } from '@cloudflare/kumo'
import { ArrowSquareOutIcon, ClockIcon, DownloadSimpleIcon, PlusIcon, ProhibitIcon, QrCodeIcon, ReceiptIcon, WarningCircleIcon, XIcon } from '@phosphor-icons/react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ConfirmButton, DIALOG_FIT, ErrorBanner, PageHeader, Panel, StatusBadge, useToast } from '../components/ui'
import { LowBalanceAlertButton } from '../components/LowBalanceAlert'
import { RedeemDialog } from '../components/RedeemDialog'
import { PaymentMethodPicker } from '../components/PaymentMethodPicker'
import { amountField, billingMethods, defaultMethod, isLocalCurrency, methodKey, creditPerUnit, minorPerUnit, processingFee, topupLimits } from '../lib/payment'
import { OrderPurpose } from '../components/OrderPurpose'
import { useI18n, type MessageKey } from '../i18n'
import { api, billingConfigQuery, post, type BalanceEntry, type BillingConfig, type BillingMethod, type LocalCurrency, type PayCurrency, type Topup, type TopupPage } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useBranding } from '../lib/branding'
import { invoiceHtml, printInvoice, type InvoiceData } from '../lib/invoice'
import { chargeFor, formatBalance, formatDate, formatIdr, formatIdrEstimate, formatMinor, formatMoney, formatNumber, formatPaid, formatRupiahRate, formatUsdCents, formatUsdRate, isIdr, nanoToUsd } from '../lib/format'

const PRESETS = [10_000, 50_000, 100_000, 200_000]
/** Whole dollars, for gateways that charge USD. */
const PRESETS_USD = [5, 10, 25, 50]
/** Quick amounts per local currency, roughly $5-$50 to $10-$100. */
const PRESETS_LOCAL: Record<LocalCurrency, number[]> = {
  sgd: [10, 20, 50, 100],
  myr: [50, 100, 200, 500],
  php: [500, 1_000, 2_500, 5_000],
  inr: [500, 1_000, 2_500, 5_000],
}

/** The QRIS code of a pending top-up (rendered by the backend as SVG). */
export function QrDialog({ topup }: { topup: Pick<Topup, 'order_id' | 'created_at' | 'pay_currency' | 'amount_idr' | 'amount_usd_cents' | 'amount_minor'> }) {
  const { t } = useI18n()
  // Opens by itself right after a QRIS top-up is created.
  const [open, setOpen] = useState(() => Date.now() - new Date(topup.created_at).getTime() < 15_000)
  const { data, isLoading } = useQuery({
    queryKey: ['topup-qr', topup.order_id],
    queryFn: () => api<{ svg: string }>(`/billing/topups/${encodeURIComponent(topup.order_id)}/qr`),
    enabled: open,
    staleTime: Infinity,
  })
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger render={(p) => <Button {...p} size="sm" variant="primary" icon={<QrCodeIcon />}>{t('credits.showQr')}</Button>} />
      <Dialog className={DIALOG_FIT} size="sm">
        <div className="flex shrink-0 items-center justify-between border-b border-kumo-hairline px-6 py-4">
          <Dialog.Title className="text-lg font-semibold">{t('credits.qrTitle', { amount: formatPaid(topup) })}</Dialog.Title>
          <Dialog.Close render={(p) => <Button {...p} variant="ghost" shape="square" size="sm" icon={<XIcon />} aria-label={t('common.close')} />} />
        </div>
        <div className="flex flex-col items-center gap-3 px-6 py-5">
          {data ? (
            <img src={`data:image/svg+xml;utf8,${encodeURIComponent(data.svg)}`} alt={t('credits.qrAlt')} className="h-64 w-64 rounded-lg bg-white p-2" />
          ) : (
            <div className="h-64 w-64 animate-pulse rounded-lg bg-kumo-tint" aria-busy={isLoading} />
          )}
          <p className="text-center"><Text variant="secondary" size="sm">{t('credits.qrHelp')}</Text></p>
          <Text variant="mono">{topup.order_id}</Text>
        </div>
      </Dialog>
    </Dialog.Root>
  )
}

/**
 * The top-up form. `nano` prefills it with what that much credit costs (in the
 * chosen method's currency) each time it opens; `small` and `label` restyle the
 * button that opens it.
 */
export function TopUpDialog({ cfg, nano, small, label }: {
  cfg: BillingConfig
  nano?: number
  small?: boolean
  label?: string
}) {
  const { t } = useI18n()
  const toast = useToast()
  const qc = useQueryClient()
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState('')
  const methods = billingMethods(cfg)
  const preferred = defaultMethod(cfg, methods)
  const [methodId, setMethodId] = useState(preferred ? methodKey(preferred) : '')
  const chosen = methods.find((m) => methodKey(m) === methodId) ?? methods[0]
  const idr = isIdr()
  // What the user typed (or picked), in the currency they typed it in: switching
  // methods converts from it, so going back to that currency restores it as it was.
  const [typed, setTyped] = useState<{ value: string; currency: PayCurrency } | null>(null)
  const value = Number(amount)
  // The chosen method's gateway decides what the payer is charged in; credits may be in the other currency.
  const payCurrency = chosen?.pay_currency ?? cfg.pay_currency
  const usdPay = payCurrency === 'usd'
  const localPay = isLocalCurrency(payCurrency)
  // Every currency but rupiah is typed with cents.
  const unit = minorPerUnit(payCurrency)
  // The method's own minimum (a gateway's smallest charge) may be above the site's.
  const least = chosen ? chosen.min_charge / unit : 0
  const limits = topupLimits(cfg, payCurrency)
  const min = Math.max(limits.min, least)
  const max = limits.max
  const minor = Math.round(value * unit)
  const valid = amount !== '' && value >= min && value <= max && Math.abs(value * unit - minor) < 1e-6
  const formatPay = (v: number) => formatMinor(payCurrency, Math.round(v * unit))
  // The channel's processing fee comes on top of the amount; the credit is bought by the amount alone.
  const feeMinor = valid ? processingFee(chosen, minor) : 0
  const fee = feeMinor / unit
  const total = value + fee
  const tooLow = amount !== '' && value < min
  const tooHigh = amount !== '' && value > max
  const enter = (v: string) => {
    setAmount(v)
    setTyped({ value: v, currency: payCurrency })
  }
  /** The same amount in another pay currency, at the site's rates. */
  const convert = (v: string, from: PayCurrency, to: PayCurrency) => {
    const n = Number(v)
    if (from === to || v === '' || !Number.isFinite(n)) return v
    const converted = (n * creditPerUnit(cfg, from)) / creditPerUnit(cfg, to)
    return to === 'idr' ? String(Math.round(converted)) : converted.toFixed(2)
  }
  // What the amount buys: paid in the credit currency it goes in as it is, else at the rates.
  const creditValue = value * creditPerUnit(cfg, payCurrency)
  const credit = idr
    ? formatIdr(valid ? Math.floor(creditValue) : 0)
    : usdPay ? formatUsdCents(minor) : `$${creditValue.toFixed(payCurrency === 'idr' ? 4 : 2)}`
  const presets = usdPay ? PRESETS_USD : localPay ? PRESETS_LOCAL[payCurrency] : PRESETS

  const create = useMutation({
    mutationFn: () =>
      post<Topup>('/billing/topups', {
        ...amountField(payCurrency, minor),
        ...(chosen ? { method: chosen.method, pay_currency: chosen.pay_currency, provider: chosen.provider } : {}),
      }),
    onSuccess: (topup) => {
      qc.invalidateQueries({ queryKey: ['topups'] })
      if (topup.payment_link_url) window.open(topup.payment_link_url, '_blank', 'noopener')
      setOpen(false)
    },
    onError: toast.error,
  })
  // A prefilled amount follows the method's currency; a typed one is cleared when the currency changes.
  const prefill = (m: BillingMethod | undefined) => (nano != null ? String(chargeFor(cfg, nano, m?.pay_currency)) : '')
  const chooseMethod = (key: string) => {
    const next = methods.find((m) => methodKey(m) === key)
    if (typed) setAmount(convert(typed.value, typed.currency, next?.pay_currency ?? cfg.pay_currency))
    else if (nano != null) setAmount(prefill(next))
    setMethodId(key)
  }
  const onOpenChange = (next: boolean) => {
    setOpen(next)
    setTyped(null)
    if (next) {
      setMethodId(preferred ? methodKey(preferred) : '')
      setAmount(prefill(preferred))
    }
    if (!next) {
      setAmount('')
      create.reset()
    }
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (valid) create.mutate()
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Trigger
        render={(p) => (
          <Button {...p} variant="primary" size={small ? 'sm' : undefined} className={small ? 'self-start' : undefined} icon={<PlusIcon />} disabled={!cfg.enabled}>
            {label ?? t('credits.topUpButton')}
          </Button>
        )}
      />
      <Dialog className={DIALOG_FIT} size="base">
        <div className="flex shrink-0 items-center justify-between border-b border-kumo-hairline px-6 py-4">
          <Dialog.Title className="text-lg font-semibold">{t('credits.modalTitle')}</Dialog.Title>
          <Dialog.Close render={(p) => <Button {...p} variant="ghost" shape="square" size="sm" icon={<XIcon />} aria-label={t('common.close')} />} />
        </div>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
            {/* The method comes first: it decides the currency the amount is typed in. */}
            <div className="space-y-1.5">
              <PaymentMethodPicker methods={methods} value={methodId} onChange={chooseMethod} />
              <Text variant="secondary" size="xs">
                {localPay || chosen?.provider === 'hitpay' ? t('credits.chargedLocal', { currency: payCurrency.toUpperCase() }) : t(usdPay ? 'credits.chargedUsd' : 'credits.chargedIdr')}
              </Text>
            </div>
            <div className="space-y-3">
              <Input
                label={localPay ? t('credits.amountIn', { currency: payCurrency.toUpperCase() }) : t(usdPay ? 'credits.amountUsd' : 'credits.amount')}
                type="number"
                inputMode={unit > 1 ? 'decimal' : 'numeric'}
                min={min}
                max={max}
                step={unit > 1 ? 0.01 : 1}
                required
                placeholder={t('credits.amountPlaceholder')}
                value={amount}
                onChange={(e) => enter(e.target.value)}
                description={t('credits.range', { min: formatPay(min), max: formatPay(max) })}
                error={tooLow ? t('credits.belowMin', { min: formatPay(min) }) : tooHigh ? t('credits.aboveMax', { max: formatPay(max) }) : undefined}
              />
              <div className="grid grid-cols-4 gap-2">
                {presets.filter((p) => p >= min && p <= max).map((p) => (
                  <Button key={p} type="button" variant={value === p ? 'primary' : 'secondary'} className="w-full justify-center" onClick={() => enter(String(p))}>
                    {usdPay ? `$${p}` : formatNumber(p)}
                  </Button>
                ))}
              </div>
            </div>
            <div className="rounded-lg bg-kumo-tint px-4 py-3">
              <div className="space-y-1.5">
                {/* Paid and credited in the same currency: the amount goes in as it is, no rate to show. */}
                {localPay && (
                  <div className="flex items-center justify-between gap-4">
                    <Text variant="secondary" size="sm">{t('credits.rate')}</Text>
                    <Text variant="mono">1 {payCurrency.toUpperCase()} = {idr ? formatRupiahRate(creditPerUnit(cfg, payCurrency)) : formatUsdRate(creditPerUnit(cfg, payCurrency))}</Text>
                  </div>
                )}
                {/* The dollar rate matters only where dollars meet rupiah: paying rupiah for dollar credit, or dollars for rupiah credit. */}
                {(idr ? usdPay : payCurrency === 'idr') && (
                  <div className="flex items-center justify-between gap-4">
                    <Text variant="secondary" size="sm">{localPay ? '' : t('credits.rate')}</Text>
                    <Text variant="mono">1 USD = {formatIdr(cfg.idr_per_usd)}</Text>
                  </div>
                )}
                <div className="flex items-center justify-between gap-4">
                  <Text variant="secondary" size="sm">{t('credits.youGet')}</Text>
                  <Text variant="mono" size="lg">{valid || idr ? credit : '—'}</Text>
                </div>
              </div>
              {/* What is paid, apart from what it buys. */}
              {fee > 0 && (
                <div className="mt-2.5 space-y-1.5 border-t border-kumo-hairline pt-2.5">
                  <div className="flex items-center justify-between gap-4">
                    <Text variant="secondary" size="sm">{t('pay.processingFee')}</Text>
                    <Text variant="mono">{formatPay(fee)}</Text>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-sm font-medium text-kumo-strong">{t('pay.total')}</span>
                    <span className="font-mono text-sm font-semibold text-kumo-strong">{formatPay(total)}</span>
                  </div>
                </div>
              )}
            </div>
            <Banner variant="alert" icon={<WarningCircleIcon weight="fill" />} description={t('credits.noRefund')} />
            <ErrorBanner error={create.error} />
          </div>
          <div className="shrink-0 space-y-2 border-t border-kumo-hairline px-6 py-4">
            <Button type="submit" variant="primary" size="lg" className="w-full justify-center" loading={create.isPending} disabled={!valid}>
              {valid ? t('credits.pay', { amount: formatPay(total) }) : t('credits.topUpButton')}
            </Button>
            <p className="text-center text-xs text-kumo-subtle">{t(usdPay || localPay ? 'credits.redirectNoteUsd' : 'credits.redirectNote')}</p>
          </div>
        </form>
      </Dialog>
    </Dialog.Root>
  )
}

/**
 * Builds and opens invoices for paid orders and balance-bought packages, billed
 * to the name and email from the user's profile.
 */
function useInvoice() {
  const { t, lang } = useI18n()
  const { me } = useAuth()
  const brand = useBranding()
  const open = (d: Omit<InvoiceData, 'billedTo' | 'seller'>) => {
    const html = invoiceHtml(
      { ...d, billedTo: { name: nameOf(me), email: me?.email ?? '' }, seller: { name: brand.site_name, url: brand.site_url } },
      {
        title: t('invoice.title'),
        number: t('invoice.number'),
        date: t('invoice.date'),
        billedTo: t('invoice.billedTo'),
        description: t('invoice.description'),
        amount: t('invoice.amount'),
        total: t('invoice.total'),
        method: t('invoice.method'),
        paid: t('invoice.paid'),
        footer: t('invoice.footer'),
      },
      lang === 'id' ? 'id-ID' : 'en-US',
    )
    printInvoice(html)
  }
  const forTopup = (x: Topup) =>
    open({
      number: x.order_id,
      date: x.paid_at ?? x.created_at,
      item: x.kind === 'package'
        ? { title: t('invoice.packageItem', { name: x.package_name ?? '—' }) }
        : { title: t('invoice.topupItem'), detail: t('invoice.topupDetail', { credit: formatMoney(x.credit_nano, x.epoch) }) },
      // The channel's processing fee is part of what was paid: listed apart from what it bought.
      ...(x.processing_fee > 0
        ? {
            itemAmount: formatPaid({ ...x, amount_idr: x.amount_idr - x.processing_fee, amount_usd_cents: x.amount_usd_cents - x.processing_fee, amount_minor: x.amount_minor - x.processing_fee }),
            fee: { label: t('pay.processingFee'), amount: formatPaid({ ...x, amount_idr: x.processing_fee, amount_usd_cents: x.processing_fee, amount_minor: x.processing_fee }) },
          }
        : {}),
      amount: formatPaid(x),
      method: x.method ? t(`method.${x.method}` as MessageKey) : '—',
    })
  /** A transaction row with an `invoice_id`: a paid order (looked up for what was paid) or a package bought with the balance. */
  const forEntry = async (e: BalanceEntry) => {
    if (!e.invoice_id) return
    if (e.kind === 'package') {
      return open({
        number: `PKG-${e.invoice_id.replace(/-/g, '').slice(0, 12).toUpperCase()}`,
        date: e.created_at,
        item: { title: t('invoice.packageItem', { name: e.reference ?? '—' }) },
        amount: formatMoney(Math.abs(e.amount_nano), e.epoch),
        method: t('invoice.balance'),
      })
    }
    forTopup(await api<Topup>(`/billing/topups/${encodeURIComponent(e.invoice_id)}`))
  }
  return { forTopup, forEntry }
}

function InvoiceButton({ onClick, loading }: { onClick: () => void; loading?: boolean }) {
  const { t } = useI18n()
  return (
    <Button size="sm" variant="ghost" icon={<DownloadSimpleIcon />} loading={loading} onClick={onClick} title={t('invoice.downloadHint')}>
      {t('invoice.download')}
    </Button>
  )
}

const TOPUPS_PER_PAGE = 10

export default function Credits() {
  const qc = useQueryClient()
  const toast = useToast()
  const { t } = useI18n()
  const { me } = useAuth()
  const idr = isIdr()
  const { data: cfg } = useQuery(billingConfigQuery)
  const invoice = useInvoice()
  const [tab, setTab] = useState<'transactions' | 'payments'>('transactions')
  const [page, setPage] = useState(1)
  const { data, isLoading } = useQuery({
    queryKey: ['topups', page],
    queryFn: () => api<TopupPage>(`/billing/topups?limit=${TOPUPS_PER_PAGE}&offset=${(page - 1) * TOPUPS_PER_PAGE}`),
    placeholderData: keepPreviousData,
    // Poll while a payment is pending so the balance updates once the webhook lands.
    refetchInterval: (q) => (q.state.data?.pending ? 5000 : false),
  })
  const topups = data?.items ?? []

  // Celebrate only a payment that completes while the page is open, not the
  // completed ones that are already there on the first load.
  const completedCount = data?.completed
  const prevCompleted = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (completedCount == null) return
    if (prevCompleted.current != null && completedCount > prevCompleted.current) {
      qc.invalidateQueries({ queryKey: ['me'] })
      qc.invalidateQueries({ queryKey: ['transactions'] })
      toast.success(t('credits.paidTitle'), t('credits.paidDesc'))
    }
    prevCompleted.current = completedCount
  }, [completedCount, qc, toast, t])

  const pending = data?.pending ?? undefined
  const balance = me?.balance_nano ?? 0

  // A cancelled top-up is marked expired; paying its link afterwards still credits it.
  const cancel = useMutation({
    mutationFn: (orderId: string) => post<Topup>(`/billing/topups/${encodeURIComponent(orderId)}/cancel`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['topups'] })
      toast.success(t('credits.cancelled'))
    },
    onError: toast.error,
  })
  const cancelButton = (orderId: string) => (
    <ConfirmButton
      size="sm"
      variant="ghost"
      icon={<XIcon />}
      loading={cancel.isPending && cancel.variables === orderId}
      title={t('credits.cancelTitle')}
      description={t('credits.cancelConfirm')}
      confirmLabel={t('credits.cancelPayment')}
      onConfirm={() => cancel.mutate(orderId)}
    >
      {t('credits.cancel')}
    </ConfirmButton>
  )

  return (
    <>
      <PageHeader
        title={t('nav.billing')}
        description={t(cfg?.pay_currency === 'usd' ? 'credits.subtitleUsd' : cfg && isLocalCurrency(cfg.pay_currency) ? 'credits.subtitleLocal' : 'credits.subtitle')}
        actions={
          <div className="flex flex-wrap gap-2">
            <LowBalanceAlertButton />
            <RedeemDialog />
            {cfg && <TopUpDialog cfg={cfg} />}
          </div>
        }
      />

      <div className="space-y-6">
        <LayerCard>
          <LayerCard.Primary className="flex flex-row flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <Text variant="secondary" size="sm">{t('credits.balanceCard')}</Text>
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-mono text-3xl font-semibold text-kumo-strong">{formatBalance(balance)}</span>
                {cfg && !idr && balance > 0 && <span className="text-kumo-subtle">≈ {formatIdrEstimate(nanoToUsd(balance), cfg.idr_per_usd).slice(1)}</span>}
              </div>
            </div>
            {cfg && !idr && <Text variant="secondary" size="xs">{t('credits.rateLine', { rate: formatIdr(cfg.idr_per_usd) })}</Text>}
          </LayerCard.Primary>
        </LayerCard>

        {cfg && !cfg.enabled && (
          <Banner variant="secondary" icon={<ProhibitIcon weight="fill" />} title={t('credits.unavailableTitle')} description={t('credits.unavailableDesc')} />
        )}
        {pending && (
          <Banner
            variant="alert"
            icon={<ClockIcon weight="fill" />}
            title={t('credits.pendingTitle', { amount: formatPaid(pending) })}
            description={t('credits.pendingDesc')}
            action={
              <div className="flex flex-wrap gap-2">
                {pending.payment_link_url ? (
                  <LinkButton href={pending.payment_link_url} external size="sm" icon={<ArrowSquareOutIcon />}>
                    {t('credits.openPayment')}
                  </LinkButton>
                ) : pending.payment_code ? (
                  <QrDialog key={pending.order_id} topup={pending} />
                ) : null}
                {cancelButton(pending.order_id)}
              </div>
            }
          />
        )}

        <div>
        <Tabs
          className="mb-4"
          variant="underline"
          value={tab}
          onValueChange={(v) => setTab(v as typeof tab)}
          tabs={[
            { value: 'transactions', label: t('credits.tabTransactions') },
            { value: 'payments', label: t('credits.tabPayments') },
          ]}
        />
        {tab === 'transactions' ? <Transactions /> : (
        <Panel flush>
          {!isLoading && topups.length === 0 ? (
            <Empty size="sm" icon={<ReceiptIcon size={32} />} title={t('credits.emptyTitle')} description={t('credits.emptyDesc')} />
          ) : (
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head>{t('col.date')}</Table.Head>
                  <Table.Head>{t('pay.purpose')}</Table.Head>
                  <Table.Head>{t('col.amount')}</Table.Head>
                  <Table.Head>{t('col.credit')}</Table.Head>
                  <Table.Head>{t('col.status')}</Table.Head>
                  <Table.Head className="hidden sm:table-cell">{t('col.orderId')}</Table.Head>
                  <Table.Head>{t('col.action')}</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {topups.map((x) => (
                  <Table.Row key={x.order_id}>
                    <Table.Cell><Text variant="secondary" size="sm">{formatDate(x.created_at)}</Text></Table.Cell>
                    <Table.Cell className="max-w-56">
                      <OrderPurpose kind={x.kind} packageName={x.package_name} />
                      {x.method && (
                        <div className="mt-1">
                          <Badge variant="outline">{t(`method.${x.method}` as MessageKey)}</Badge>
                        </div>
                      )}
                    </Table.Cell>
                    <Table.Cell>{formatPaid(x)}</Table.Cell>
                    <Table.Cell>
                      {x.kind === 'topup' ? <Text variant="mono">{formatMoney(x.credit_nano, x.epoch)}</Text> : <span className="text-kumo-subtle">—</span>}
                    </Table.Cell>
                    <Table.Cell><StatusBadge status={x.status} /></Table.Cell>
                    <Table.Cell className="hidden sm:table-cell">
                      <span title={x.order_id} className="block max-w-40 truncate font-mono text-xs text-kumo-subtle">{x.order_id}</span>
                    </Table.Cell>
                    <Table.Cell>
                      {x.status === 'pending' ? (
                        <div className="flex flex-wrap items-center gap-1">
                          {x.payment_link_url && (
                            <LinkButton href={x.payment_link_url} external size="sm" variant="primary" icon={<ArrowSquareOutIcon />}>
                              {t('credits.payNow')}
                            </LinkButton>
                          )}
                          {cancelButton(x.order_id)}
                        </div>
                      ) : x.status === 'completed' ? (
                        <InvoiceButton onClick={() => invoice.forTopup(x)} />
                      ) : (
                        <span className="text-kumo-subtle">—</span>
                      )}
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          )}
          {data && data.total > TOPUPS_PER_PAGE && (
            <div className="flex justify-center border-t border-kumo-hairline px-5 py-3 sm:justify-end">
              <Pagination page={page} setPage={setPage} perPage={TOPUPS_PER_PAGE} totalCount={data.total} />
            </div>
          )}
        </Panel>
        )}
        </div>
      </div>
    </>
  )
}

const TX_PER_PAGE = 10

/** Everything that changed the balance besides usage: top-ups, vouchers, affiliate rewards, admin changes. */
function Transactions() {
  const { t } = useI18n()
  const toast = useToast()
  const invoice = useInvoice()
  const download = useMutation({ mutationFn: invoice.forEntry, onError: toast.error })
  const [page, setPage] = useState(1)
  const { data, isLoading } = useQuery({
    queryKey: ['transactions', page],
    queryFn: () => api<{ items: BalanceEntry[]; total: number }>(`/billing/transactions?limit=${TX_PER_PAGE}&offset=${(page - 1) * TX_PER_PAGE}`),
    placeholderData: keepPreviousData,
  })
  const items = data?.items ?? []
  const detail = (e: BalanceEntry) => {
    switch (e.kind) {
      case 'topup':
      case 'refund':
      case 'coupon':
      case 'package':
        return e.reference ? <span className="font-mono text-xs">{e.reference}</span> : '—'
      case 'affiliate_commission':
      case 'affiliate_reversal': return e.reference ? t('users.balReferee', { email: e.reference }) : '—'
      case 'admin_credit': return t(e.amount_nano < 0 ? 'credits.tx.adminDeducted' : 'credits.tx.adminAdded')
      case 'initial': return t('credits.tx.initialDesc')
      default: return '—'
    }
  }
  return (
    <Panel flush>
      {!isLoading && items.length === 0 ? (
        <Empty size="sm" icon={<ReceiptIcon size={32} />} title={t('credits.tx.emptyTitle')} description={t('credits.tx.emptyDesc')} />
      ) : (
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.Head>{t('col.date')}</Table.Head>
              <Table.Head>{t('users.balType')}</Table.Head>
              <Table.Head>{t('users.balDetail')}</Table.Head>
              <Table.Head className="text-right">{t('col.credit')}</Table.Head>
              <Table.Head className="w-0" />
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {items.map((e, i) => (
              <Table.Row key={`${e.kind}-${e.created_at}-${i}`}>
                <Table.Cell className="whitespace-nowrap"><Text variant="secondary" size="sm">{formatDate(e.created_at)}</Text></Table.Cell>
                <Table.Cell><Badge variant={e.amount_nano < 0 ? 'neutral' : 'success'}>{t(`credits.tx.${e.kind}`)}</Badge></Table.Cell>
                <Table.Cell><Text size="sm">{detail(e)}</Text></Table.Cell>
                <Table.Cell className="whitespace-nowrap text-right">
                  <span className={`font-mono text-sm ${e.amount_nano < 0 ? 'text-kumo-subtle' : 'text-kumo-success'}`}>
                    {e.amount_nano < 0 ? '−' : '+'}{formatMoney(Math.abs(e.amount_nano), e.epoch)}
                  </span>
                </Table.Cell>
                <Table.Cell className="text-right">
                  {e.invoice_id && (
                    <InvoiceButton loading={download.isPending && download.variables === e} onClick={() => download.mutate(e)} />
                  )}
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      )}
      {data && data.total > TX_PER_PAGE && (
        <div className="flex justify-center border-t border-kumo-hairline px-5 py-3 sm:justify-end">
          <Pagination page={page} setPage={setPage} perPage={TX_PER_PAGE} totalCount={data.total} />
        </div>
      )}
    </Panel>
  )
}
