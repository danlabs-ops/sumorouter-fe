import { Badge, Banner, Button, Checkbox, Dialog, Empty, LayerCard, LinkButton, Meter, Table, Text } from '@cloudflare/kumo'
import { ArrowSquareOutIcon, ClockIcon, CreditCardIcon, InfoIcon, PackageIcon, ShoppingCartIcon, WalletIcon, WarningCircleIcon, XIcon } from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ModelChips } from '../components/ModelChips'
import { PackageModels, PackageStatusBadge, Tokens } from '../components/Packages'
import { ConfirmButton, DIALOG_FIT, DialogShell, ErrorBanner, PageHeader, Panel, useToast } from '../components/ui'
import { PaymentMethodPicker } from '../components/PaymentMethodPicker'
import { billingMethods, defaultMethod, methodKey, methodLabel, minorPerUnit, processingFee } from '../lib/payment'
import { useI18n } from '../i18n'
import { api, billingConfigQuery, post, type BillingConfig, type Package, type PackageOrder, type PackagesView, type Topup, type UserPackage } from '../lib/api'
import { useAuth } from '../lib/auth'
import { chargeFor, formatBalance, formatCompact, formatDate, formatMinor, formatMoney, formatNumber, formatPaid, formatRelative } from '../lib/format'
import { QrDialog } from './Credits'

type Method = 'balance' | 'payment'

/** Choose how to pay for a package: from the balance, or straight through the payment gateway. */
function BuyDialog({ pkg, cfg }: { pkg: Package; cfg: BillingConfig | undefined }) {
  const { t } = useI18n()
  const toast = useToast()
  const qc = useQueryClient()
  const { me } = useAuth()
  const [open, setOpen] = useState(false)
  const gateway = !!cfg?.enabled
  const [method, setMethod] = useState<Method>('balance')
  const methods = billingMethods(cfg)
  const preferred = defaultMethod(cfg, methods)
  const [payWith, setPayWith] = useState(preferred ? methodKey(preferred) : '')
  const chosen = methods.find((m) => methodKey(m) === payWith) ?? methods[0]
  const balance = me?.balance_nano ?? 0
  // Only comparable when the price is booked in today's currency.
  const short = (cfg == null || pkg.epoch === cfg.epoch) && balance < pkg.price_nano
  // Paid through a channel with a processing fee: what the gateway charges (price plus fee),
  // in its currency. Only known when the price is booked in today's currency.
  const charge = (() => {
    if (method !== 'payment' || !cfg || !chosen || pkg.epoch !== cfg.epoch) return null
    const base = chargeFor(cfg, pkg.price_nano, chosen.pay_currency, false)
    const minor = Math.round(base * minorPerUnit(chosen.pay_currency))
    const fee = processingFee(chosen, minor)
    if (fee <= 0) return null
    const fmt = (n: number) => formatMinor(chosen.pay_currency, n)
    return { fee: fmt(fee), total: fmt(minor + fee) }
  })()
  const buy = useMutation({
    mutationFn: () =>
      post<{ user_package?: UserPackage; balance_nano?: number; order?: Topup }>(`/packages/${pkg.id}/buy`, {
        method,
        ...(method === 'payment' && chosen ? { payment_method: chosen.method, pay_currency: chosen.pay_currency, provider: chosen.provider } : {}),
      }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['packages'] })
      if (res.order) {
        qc.invalidateQueries({ queryKey: ['package-orders'] })
        if (res.order.payment_link_url) window.open(res.order.payment_link_url, '_blank', 'noopener')
      } else {
        qc.invalidateQueries({ queryKey: ['me'] })
        qc.invalidateQueries({ queryKey: ['transactions'] })
        toast.success(t('pkg.boughtTitle'), t('pkg.boughtDesc', { name: pkg.name }))
      }
      setOpen(false)
    },
  })
  const onOpenChange = (o: boolean) => {
    setOpen(o)
    if (o) {
      setMethod('balance')
      setPayWith(preferred ? methodKey(preferred) : '')
      buy.reset()
    }
  }
  const option = (value: Method, icon: ReactNode, title: string, desc: string, disabled = false) => (
    <button
      type="button"
      disabled={disabled}
      onClick={() => setMethod(value)}
      aria-pressed={method === value}
      className={`flex w-full items-start gap-3 rounded-lg border px-4 py-3 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${
        method === value ? 'border-kumo-brand/50 bg-kumo-brand/10' : 'border-kumo-line hover:bg-kumo-tint'
      }`}
    >
      <span className="mt-0.5 text-kumo-brand">{icon}</span>
      <span className="min-w-0">
        <span className="block text-sm font-medium text-kumo-strong">{title}</span>
        <span className="block text-xs text-kumo-subtle">{desc}</span>
      </span>
    </button>
  )
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Trigger
        render={(p) => (
          <Button {...p} variant="primary" icon={<ShoppingCartIcon />} disabled={!pkg.can_buy} className="w-full justify-center">
            {pkg.can_buy ? t('pkg.buy') : pkg.max_per_user != null && pkg.purchased >= pkg.max_per_user ? t('pkg.limitReached') : t('pkg.unavailable')}
          </Button>
        )}
      />
      <Dialog className={DIALOG_FIT} size="base">
        <DialogShell
          title={t('pkg.buyTitle', { name: pkg.name })}
          onSubmit={(e) => {
            e.preventDefault()
            buy.mutate()
          }}
          footer={
            <>
              <Button type="button" variant="secondary" onClick={() => setOpen(false)}>{t('common.cancel')}</Button>
              <Button type="submit" variant="primary" loading={buy.isPending}>
                {t(method === 'balance' ? 'pkg.payBalance' : 'pkg.payGateway', { amount: charge?.total ?? formatMoney(pkg.price_nano, pkg.epoch) })}
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            <div className="space-y-1 rounded-lg bg-kumo-tint px-3 py-2">
              <div className="flex items-center justify-between">
                <Text variant="secondary" size="sm">{t('pkg.tokens')}</Text>
                <Text variant="mono">{formatNumber(pkg.tokens)}</Text>
              </div>
              <div className="flex items-center justify-between">
                <Text variant="secondary" size="sm">{t('pkg.validity')}</Text>
                <Text size="sm">{t('pkg.days', { n: pkg.valid_days })}</Text>
              </div>
              <div className="flex items-center justify-between">
                <Text variant="secondary" size="sm">{t('pkg.priceLabel')}</Text>
                <Text variant="mono" size="lg">{formatMoney(pkg.price_nano, pkg.epoch)}</Text>
              </div>
              {charge && (
                <>
                  <div className="flex items-center justify-between">
                    <Text variant="secondary" size="sm">{t('pay.processingFee')}</Text>
                    <Text variant="mono">{charge.fee}</Text>
                  </div>
                  <div className="flex items-center justify-between">
                    <Text variant="secondary" size="sm">{t('pay.total')}</Text>
                    <Text variant="mono">{charge.total}</Text>
                  </div>
                </>
              )}
            </div>
            <div className="space-y-2">
              <Text size="sm" bold>{t('pay.methodLabel')}</Text>
              {option('balance', <WalletIcon size={20} />, t('pkg.methodBalance'), t('pkg.methodBalanceDesc', { amount: formatBalance(balance) }))}
              {option(
                'payment',
                <CreditCardIcon size={20} />,
                t('pkg.methodGateway'),
                gateway
                  ? t('pkg.methodGatewayDesc', {
                      method: chosen ? methodLabel(chosen, methods) : (cfg?.payment_method ?? ''),
                    })
                  : t('pkg.methodGatewayOff'),
                !gateway,
              )}
            </div>
            {method === 'payment' && methods.length > 0 && <PaymentMethodPicker methods={methods} value={payWith} onChange={setPayWith} />}
            {method === 'balance' && short && <Banner variant="alert" icon={<WarningCircleIcon weight="fill" />} description={t('pkg.balanceShort')} />}
            {method === 'payment' && <Banner variant="alert" icon={<WarningCircleIcon weight="fill" />} description={t('credits.noRefund')} />}
            <ErrorBanner error={buy.error} />
          </div>
        </DialogShell>
      </Dialog>
    </Dialog.Root>
  )
}

/** Latest gateway payments for packages; the endpoint may return a bare list or a page. */
async function fetchOrders() {
  const r = await api<PackageOrder[] | { items: PackageOrder[] }>('/packages/orders')
  return Array.isArray(r) ? r : (r?.items ?? [])
}

function ActiveCard({ p }: { p: UserPackage }) {
  const { t } = useI18n()
  // Laid out like a free token package card, so both read the same.
  return (
    <LayerCard>
      <LayerCard.Primary className="flex h-full flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <Text bold>{p.name}</Text>
          <PackageStatusBadge status={p.status} />
        </div>
        <ModelChips name={p.name} models={p.models} />
        <Meter
          label={t('freepkg.leftOf', { left: formatNumber(p.remaining_tokens) })}
          customValue={t('freequota.ofTotal', { total: formatCompact(p.tokens) })}
          value={p.tokens - p.remaining_tokens}
          max={Math.max(p.tokens, 1)}
          showValue
        />
        <div className="mt-auto text-xs text-kumo-subtle">
          <span title={formatDate(p.expires_at)}>{t('pkg.expiresIn', { when: formatRelative(p.expires_at), date: formatDate(p.expires_at) })}</span>
        </div>
      </LayerCard.Primary>
    </LayerCard>
  )
}

function CatalogCard({ p, cfg }: { p: Package; cfg: BillingConfig | undefined }) {
  const { t } = useI18n()
  return (
    <LayerCard>
      <LayerCard.Primary className="flex h-full flex-col gap-3">
        <div className="space-y-1">
          <Text bold>{p.name}</Text>
          {p.description && <Text variant="secondary" size="sm">{p.description}</Text>}
        </div>
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-mono text-2xl font-semibold text-kumo-strong"><Tokens n={p.tokens} /></span>
          <Text variant="secondary" size="sm">token</Text>
        </div>
        <span className="font-mono text-lg text-kumo-strong">{formatMoney(p.price_nano, p.epoch)}</span>
        <PackageModels slugs={p.models} max={4} name={p.name} />
        <div className="flex flex-wrap gap-1">
          <Badge variant="outline">{t('pkg.days', { n: p.valid_days })}</Badge>
          {p.max_per_user != null && <Badge variant="outline">{t('pkg.limitPerUser', { n: p.max_per_user })}</Badge>}
        </div>
        <div className="mt-auto pt-1"><BuyDialog pkg={p} cfg={cfg} /></div>
      </LayerCard.Primary>
    </LayerCard>
  )
}

export default function Packages() {
  const { t } = useI18n()
  const toast = useToast()
  const qc = useQueryClient()
  const { data: cfg } = useQuery(billingConfigQuery)
  const { data, isLoading } = useQuery({ queryKey: ['packages'], queryFn: () => api<PackagesView>('/packages') })
  const { data: orders = [] } = useQuery({
    queryKey: ['package-orders'],
    queryFn: fetchOrders,
    // Poll while a payment is pending so the package shows up once the webhook lands.
    refetchInterval: (q) => (q.state.data?.some((o) => o.status === 'pending') ? 5000 : false),
  })
  const pending = orders.find((o) => o.status === 'pending')

  // Celebrate only an order this page saw pending and then saw complete. Counting
  // completed orders instead fired on every visit: the list starts empty while it
  // loads, so the first real response always looked like a new completion.
  const seenPending = useRef(new Set<string>())
  useEffect(() => {
    let paid = false
    for (const o of orders) {
      if (o.status === 'pending') seenPending.current.add(o.order_id)
      else if (seenPending.current.delete(o.order_id) && o.status === 'completed') paid = true
    }
    if (paid) {
      qc.invalidateQueries({ queryKey: ['packages'] })
      qc.invalidateQueries({ queryKey: ['me'] })
      toast.success(t('pkg.boughtTitle'), t('pkg.paidDesc'))
    }
  }, [orders, qc, toast, t])

  const cancel = useMutation({
    mutationFn: (orderId: string) => post<Topup>(`/billing/topups/${encodeURIComponent(orderId)}/cancel`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['package-orders'] })
      toast.success(t('credits.cancelled'))
    },
    onError: toast.error,
  })

  const owned = data?.owned ?? []
  const active = owned.filter((p) => p.status === 'active')
  // Expired, used-up and revoked packages stay out of the way until asked for.
  const history = owned.filter((p) => p.status !== 'active')
  const [showHistory, setShowHistory] = useState(false)
  const catalog = data?.packages ?? []

  return (
    <>
      <PageHeader title={t('nav.packages')} description={t('pkg.subtitle')} />
      <div className="space-y-6">
        <Banner variant="secondary" icon={<InfoIcon weight="fill" />} description={t('pkg.howItWorks')} />

        {pending && (
          <Banner
            variant="alert"
            icon={<ClockIcon weight="fill" />}
            title={t('pkg.pendingTitle', { name: pending.package_name ?? t('pkg.package'), amount: formatPaid(pending) })}
            description={t('credits.pendingDesc')}
            action={
              <div className="flex flex-wrap gap-2">
                {pending.payment_link_url ? (
                  <LinkButton href={pending.payment_link_url} external size="sm" icon={<ArrowSquareOutIcon />}>{t('credits.openPayment')}</LinkButton>
                ) : pending.payment_code ? (
                  <QrDialog key={pending.order_id} topup={pending} />
                ) : null}
                <ConfirmButton
                  size="sm"
                  variant="ghost"
                  icon={<XIcon />}
                  loading={cancel.isPending}
                  title={t('credits.cancelTitle')}
                  description={t('credits.cancelConfirm')}
                  confirmLabel={t('credits.cancelPayment')}
                  onConfirm={() => cancel.mutate(pending.order_id)}
                >
                  {t('credits.cancel')}
                </ConfirmButton>
              </div>
            }
          />
        )}

        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Text variant="heading" as="h2">{t('pkg.activeTitle')}</Text>
            {/* Always shown, so users know where finished packages go. */}
            <Checkbox
              label={t('pkg.showHistory', { n: history.length })}
              checked={showHistory && history.length > 0}
              disabled={history.length === 0}
              onCheckedChange={(v: boolean) => setShowHistory(v)}
            />
          </div>
          {!isLoading && active.length === 0 ? (
            <Panel><Empty size="sm" icon={<PackageIcon size={32} />} title={t('pkg.noActive')} description={t('pkg.noActiveDesc')} /></Panel>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {active.map((p) => <ActiveCard key={p.id} p={p} />)}
            </div>
          )}
          {showHistory && history.length > 0 && (
            <Panel flush>
              <Table>
                <Table.Header>
                  <Table.Row>
                    <Table.Head>{t('pkg.package')}</Table.Head>
                    <Table.Head>{t('pkg.used')}</Table.Head>
                    <Table.Head>{t('pkg.expires')}</Table.Head>
                    <Table.Head>{t('col.status')}</Table.Head>
                    <Table.Head className="hidden sm:table-cell">{t('pkg.source')}</Table.Head>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {history.map((p) => (
                    <Table.Row key={p.id}>
                      <Table.Cell>
                        <Text size="sm" bold>{p.name}</Text>
                        <Text variant="secondary" size="xs">{formatDate(p.created_at)}</Text>
                      </Table.Cell>
                      <Table.Cell className="whitespace-nowrap">
                        <Text variant="mono"><Tokens n={p.tokens - p.remaining_tokens} /> / <Tokens n={p.tokens} /></Text>
                      </Table.Cell>
                      <Table.Cell className="whitespace-nowrap"><Text size="sm" variant="secondary">{formatDate(p.revoked_at ?? p.expires_at)}</Text></Table.Cell>
                      <Table.Cell><PackageStatusBadge status={p.status} /></Table.Cell>
                      <Table.Cell className="hidden sm:table-cell"><Text size="sm">{t(`pkg.source.${p.source}`)}</Text></Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table>
            </Panel>
          )}
        </section>

        <section className="space-y-3">
          <Text variant="heading" as="h2">{t('pkg.catalogTitle')}</Text>
          {!isLoading && catalog.length === 0 ? (
            <Panel><Empty size="sm" icon={<ShoppingCartIcon size={32} />} title={t('pkg.catalogEmpty')} /></Panel>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {catalog.map((p) => <CatalogCard key={p.id} p={p} cfg={cfg} />)}
            </div>
          )}
        </section>

      </div>
    </>
  )
}
