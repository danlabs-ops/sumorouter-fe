import { Button, LinkButton, Loader, Meter, Text } from '@cloudflare/kumo'
import {
  ArrowDownIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  CheckCircleIcon,
  CheckIcon,
  CircleIcon,
  CopyIcon,
  GiftIcon,
  KeyIcon,
  LockSimpleIcon,
  PackageIcon,
  PlusIcon,
  WalletIcon,
  WarningIcon,
  XCircleIcon,
} from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useI18n, type MessageKey } from '../../i18n'
import { api, type FreeAllowance, type KeyPage, type LogPage, type PackagesView, type UsageSummary } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { formatBalance, formatCompact, formatMoney, formatNumber, formatRelative, formatUsd } from '../../lib/format'
import type { CardSize, HomeCard } from '../../lib/homeLayout'
import { useApiBase } from '../CodeSample'
import { RedeemDialog } from '../RedeemDialog'
import { Panel, StatCard, useToast } from '../ui'
import { useModels } from '../../pages/Models'

// ---------------------------------------------------------------- data shared by several cards

const tzName = () => Intl.DateTimeFormat().resolvedOptions().timeZone

/** Midnight, `daysAgo` days back, in the browser's time zone. */
const startOfDay = (daysAgo: number) => {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - daysAgo)
  return d
}

const summaryUrl = (from: Date) =>
  `/usage/summary?${new URLSearchParams({ from: from.toISOString(), to: new Date().toISOString(), tz: tzName() })}`

export const useTodaySummary = () =>
  useQuery({ queryKey: ['usage', 'summary', 'today', tzName()], queryFn: () => api<UsageSummary>(summaryUrl(startOfDay(0))), staleTime: 60_000 })

export const useWeekSummary = () =>
  useQuery({ queryKey: ['usage', 'summary', 'week', tzName()], queryFn: () => api<UsageSummary>(summaryUrl(startOfDay(6))), staleTime: 60_000 })

export const useKeyCount = () => useQuery({ queryKey: ['keys', 'count'], queryFn: () => api<KeyPage>('/keys?limit=1') })
export const useFirstLog = () => useQuery({ queryKey: ['usage', 'logs', 'first'], queryFn: () => api<LogPage>('/usage/logs?limit=1') })

interface NotifyPrefs {
  low_balance_alert: boolean
  low_balance_threshold_nano: number | null
  default_threshold_nano: number
}

/** Whether the balance is under the same threshold the low-balance e-mail uses. */
export function useLowBalance() {
  const { me } = useAuth()
  const { data } = useQuery({ queryKey: ['notifications'], queryFn: () => api<NotifyPrefs>('/me/notifications'), enabled: !!me })
  const threshold = data ? (data.low_balance_threshold_nano ?? data.default_threshold_nano) : null
  return threshold != null && (me?.balance_nano ?? 0) < threshold
}

const link = (to: string, label: string, icon: ReactNode) => (
  <Link to={to} className="inline-flex items-center gap-1 text-kumo-link hover:underline">
    {icon}
    {label}
  </Link>
)

// ---------------------------------------------------------------- the first-run checklist

export interface SetupStep {
  done: boolean
  title: MessageKey
  desc: MessageKey
  cta: MessageKey
  to: string
}

/** The first-run checklist. Home leaves it out altogether once every step is done. */
export function SetupCard({ steps }: { steps: SetupStep[] }) {
  const { t } = useI18n()
  const done = steps.filter((s) => s.done).length
  const next = steps.findIndex((x) => !x.done)
  return (
    <Panel
      title={t('home.setup.title')}
      actions={
        <LinkButton href="/quickstart" variant="ghost" size="sm" icon={<ArrowRightIcon />}>
          {t('home.setup.guide')}
        </LinkButton>
      }
    >
      <div className="space-y-4">
        <Meter label={t('home.setup.progress', { done, total: steps.length })} value={done} max={steps.length} />
        <ol className="divide-y divide-kumo-hairline">
          {steps.map((s, i) => (
            <li key={s.title} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
              {s.done ? (
                <CheckCircleIcon size={22} weight="fill" className="mt-0.5 shrink-0 text-kumo-success" />
              ) : (
                <CircleIcon size={22} className="mt-0.5 shrink-0 text-kumo-inactive" />
              )}
              <div className="min-w-0 flex-1">
                <p className={`text-sm font-medium ${s.done ? 'text-kumo-subtle line-through' : 'text-kumo-strong'}`}>
                  {i + 1}. {t(s.title)}
                </p>
                {!s.done && <Text variant="secondary" size="sm">{t(s.desc)}</Text>}
              </div>
              {s.done ? (
                <span className="shrink-0 text-xs text-kumo-subtle">{t('home.setup.done')}</span>
              ) : (
                <LinkButton href={s.to} size="sm" variant={next === i ? 'primary' : 'secondary'}>
                  {t(s.cta)}
                </LinkButton>
              )}
            </li>
          ))}
        </ol>
      </div>
    </Panel>
  )
}

// ---------------------------------------------------------------- the three number cards

export function BalanceCard() {
  const { t } = useI18n()
  const { me } = useAuth()
  const { data: week } = useWeekSummary()
  const low = useLowBalance()
  const balance = me?.balance_nano ?? 0
  // How long the balance lasts at the pace of the last seven days.
  const perDay = (week?.totals.cost_nano ?? 0) / 7
  const days = perDay > 0 ? balance / perDay : null
  const runway = days == null ? null : days > 365 ? t('home.balance.runwayLong') : t('home.balance.runway', { n: Math.max(0, Math.floor(days)) })
  return (
    <StatCard
      label={t('home.stat.balance')}
      value={formatBalance(balance)}
      icon={<WalletIcon size={18} />}
      hint={
        <span className="flex flex-col gap-0.5">
          {low && (
            <span className="inline-flex items-center gap-1 font-medium text-kumo-danger">
              <WarningIcon size={12} weight="fill" />
              {t('home.balance.low')}
            </span>
          )}
          {runway && <span>{runway}</span>}
          {link('/billing', t('home.stat.balanceHint'), <PlusIcon size={12} />)}
        </span>
      }
    />
  )
}

export function RequestsCard() {
  const { t } = useI18n()
  const { data: today } = useTodaySummary()
  const { data: week } = useWeekSummary()
  const requests = today?.totals.requests ?? 0
  // Yesterday is the day before the last one in the weekly series.
  const series = week?.series ?? []
  const yesterday = series.length >= 2 ? series[series.length - 2].requests : undefined
  const pct = yesterday && yesterday > 0 ? Math.round(((requests - yesterday) / yesterday) * 100) : null
  return (
    <StatCard
      label={t('home.stat.today')}
      value={formatNumber(requests)}
      hint={
        <span className="flex flex-col gap-0.5">
          {pct != null && (
            <span className={`inline-flex items-center gap-1 font-medium ${pct >= 0 ? 'text-kumo-success' : 'text-kumo-subtle'}`}>
              {pct >= 0 ? <ArrowUpIcon size={12} /> : <ArrowDownIcon size={12} />}
              {t('home.req.vsYesterday', { pct: Math.abs(pct) })}
            </span>
          )}
          <span>{t('home.stat.todayHint', { cost: formatBalance(today?.totals.cost_nano ?? 0) })}</span>
          {link('/usage', t('home.stat.todayLink'), <ArrowRightIcon size={12} />)}
        </span>
      }
    />
  )
}

export function KeysCard() {
  const { t } = useI18n()
  const { data } = useKeyCount()
  return (
    <StatCard
      label={t('home.stat.keys')}
      value={formatNumber(data?.total ?? 0)}
      icon={<KeyIcon size={18} />}
      hint={link('/keys', t('home.stat.keysHint'), <ArrowRightIcon size={12} />)}
    />
  )
}

// ---------------------------------------------------------------- seven days of requests

export function UsageCard({ size }: { size: CardSize }) {
  const { t, lang } = useI18n()
  const { data, isLoading } = useWeekSummary()
  const days = (data?.series ?? []).slice(-7)
  const max = Math.max(1, ...days.map((d) => d.requests))
  const total = days.reduce((s, d) => s + d.requests, 0)
  const cost = days.reduce((s, d) => s + d.cost_nano, 0)
  const weekday = (bucket: string) => new Date(bucket).toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-US', { weekday: 'short' })
  return (
    <Panel
      title={t('home.usage.title')}
      actions={<LinkButton href="/usage" variant="ghost" size="sm" icon={<ArrowRightIcon />}>{t('home.stat.todayLink')}</LinkButton>}
    >
      {isLoading ? (
        <div className="flex justify-center py-6"><Loader /></div>
      ) : total === 0 ? (
        <Text variant="secondary" size="sm">{t('home.usage.empty')}</Text>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-kumo-subtle">
            <span className="font-mono text-kumo-strong">{formatNumber(total)}</span> {t('home.usage.requests')} · <span className="font-mono text-kumo-strong">{formatBalance(cost)}</span>
          </p>
          <div className={`flex items-end gap-1.5 ${size === 'lg' ? 'h-40' : 'h-28'}`} role="img" aria-label={t('home.usage.title')}>
            {days.map((d) => (
              <div key={d.bucket} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${weekday(d.bucket)}: ${formatNumber(d.requests)}`}>
                <div className="w-full rounded-t bg-kumo-brand/80" style={{ height: `${Math.max(3, (d.requests / max) * 100)}%` }} />
                <span className="text-[10px] text-kumo-subtle">{weekday(d.bucket)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </Panel>
  )
}

// ---------------------------------------------------------------- the latest requests

export function ActivityCard({ size }: { size: CardSize }) {
  const { t } = useI18n()
  const { data, isLoading } = useQuery({ queryKey: ['usage', 'logs', 'recent'], queryFn: () => api<LogPage>('/usage/logs?limit=5'), staleTime: 30_000 })
  const rows = (data?.items ?? []).slice(0, size === 'lg' ? 5 : 4)
  return (
    <Panel
      title={t('home.activity.title')}
      actions={<LinkButton href="/usage" variant="ghost" size="sm" icon={<ArrowRightIcon />}>{t('home.activity.viewAll')}</LinkButton>}
    >
      {isLoading ? (
        <div className="flex justify-center py-6"><Loader /></div>
      ) : rows.length === 0 ? (
        <Text variant="secondary" size="sm">{t('home.activity.empty')}</Text>
      ) : (
        <ul className="divide-y divide-kumo-hairline">
          {rows.map((r) => {
            const ok = r.status_code < 400
            return (
              <li key={r.id} className="flex items-center gap-3 py-2 first:pt-0 last:pb-0">
                {ok ? <CheckCircleIcon size={18} weight="fill" className="shrink-0 text-kumo-success" /> : <XCircleIcon size={18} weight="fill" className="shrink-0 text-kumo-danger" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-kumo-strong">{r.model_slug}</p>
                  <p className="text-xs text-kumo-subtle">
                    {formatRelative(r.created_at)} · {ok ? `${formatNumber(r.latency_ms)} ms` : `HTTP ${r.status_code}`}
                  </p>
                </div>
                {size === 'lg' && <span className="shrink-0 font-mono text-xs text-kumo-subtle">{formatBalance(r.cost_nano)}</span>}
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}

// ---------------------------------------------------------------- how to reach the API

type Lang = 'curl' | 'python' | 'javascript'
const LANG_LABEL: Record<Lang, string> = { curl: 'cURL', python: 'Python', javascript: 'JavaScript' }

/** The same first request in three languages, wired to this site's base URL and the cheapest model. */
function samples(base: string, model: string): Record<Lang, string> {
  return {
    curl: `curl ${base}/chat/completions \\\n  -H "Authorization: Bearer $API_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{"model":"${model}","messages":[{"role":"user","content":"Hello"}]}'`,
    python: `from openai import OpenAI\n\nclient = OpenAI(base_url="${base}", api_key="API_KEY")\nr = client.chat.completions.create(\n    model="${model}",\n    messages=[{"role": "user", "content": "Hello"}],\n)\nprint(r.choices[0].message.content)`,
    javascript: `import OpenAI from "openai"\n\nconst client = new OpenAI({ baseURL: "${base}", apiKey: process.env.API_KEY })\nconst r = await client.chat.completions.create({\n  model: "${model}",\n  messages: [{ role: "user", content: "Hello" }],\n})\nconsole.log(r.choices[0].message.content)`,
  }
}

/** A copy button that confirms with a tick and a toast. */
function CopyButton({ text, label, size = 'sm' }: { text: string; label: string; size?: 'sm' | 'xs' }) {
  const { t } = useI18n()
  const toast = useToast()
  const [done, setDone] = useState(false)
  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => {
        setDone(true)
        toast.success(t('home.api.copied'))
        setTimeout(() => setDone(false), 1500)
      },
      toast.error,
    )
  return (
    <Button type="button" size={size === 'xs' ? 'sm' : 'sm'} variant="secondary" icon={done ? <CheckIcon /> : <CopyIcon />} aria-label={label} title={label} onClick={copy}>
      {t(done ? 'home.api.copied' : 'home.api.copy')}
    </Button>
  )
}

/** Code that follows the theme and wraps instead of running off the card. */
function CodeTabs({ code }: { code: Record<Lang, string> }) {
  const { t } = useI18n()
  const [lang, setLang] = useState<Lang>('curl')
  return (
    <div className="overflow-hidden rounded-lg border border-kumo-line">
      <div className="flex items-center justify-between gap-2 border-b border-kumo-line bg-kumo-tint px-2 py-1.5">
        <div role="tablist" aria-label={t('home.api.samples')} className="flex gap-1">
          {(Object.keys(LANG_LABEL) as Lang[]).map((l) => (
            <button
              key={l}
              type="button"
              role="tab"
              aria-selected={lang === l}
              onClick={() => setLang(l)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium ${lang === l ? 'bg-kumo-base text-kumo-strong shadow-sm' : 'text-kumo-subtle hover:text-kumo-default'}`}
            >
              {LANG_LABEL[l]}
            </button>
          ))}
        </div>
        <CopyButton text={code[lang]} label={t('home.api.copySnippet')} />
      </div>
      <pre className="m-0 bg-kumo-base p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap text-kumo-strong [overflow-wrap:anywhere]">
        <code>{code[lang]}</code>
      </pre>
    </div>
  )
}

export function ApiCard({ size }: { size: CardSize }) {
  const { t } = useI18n()
  const { base } = useApiBase()
  const { data: models = [] } = useModels()
  const { data: keys } = useKeyCount()
  // The cheapest chat model makes a first test cost next to nothing.
  const cheapest = [...models]
    .filter((m) => m.mode === 'chat')
    .sort((a, b) => a.prompt_price_nano + a.completion_price_nano - (b.prompt_price_nano + b.completion_price_nano))[0]
  const wide = size === 'lg'
  const hasKey = (keys?.total ?? 0) > 0

  const info = (
    <div className="space-y-4">
      <div>
        <p className="mb-1.5 text-xs font-medium tracking-wide text-kumo-subtle uppercase">{t('home.api.baseUrl')}</p>
        <div className="flex items-center gap-2">
          <code className="min-w-0 flex-1 truncate rounded-md border border-kumo-line bg-kumo-tint px-2.5 py-1.5 font-mono text-xs text-kumo-strong" title={base}>{base}</code>
          <CopyButton text={base} label={t('home.api.copy')} />
        </div>
      </div>
      {cheapest && (
        <div>
          <p className="mb-1.5 text-xs font-medium tracking-wide text-kumo-subtle uppercase">{t('home.api.model')}</p>
          <span className="inline-flex max-w-full items-center rounded-full border border-kumo-line bg-kumo-tint px-2.5 py-1 font-mono text-xs text-kumo-strong">
            <span className="truncate">{cheapest.slug}</span>
          </span>
        </div>
      )}
      <p className="flex items-start gap-2 text-sm text-kumo-subtle">
        <KeyIcon size={16} className="mt-0.5 shrink-0" />
        <span>
          {hasKey ? t('home.api.keyHave') : t('home.api.keyNone')}{' '}
          <Link to="/keys" className="text-kumo-link hover:underline">{t(hasKey ? 'home.stat.keysHint' : 'home.api.keyCreate')}</Link>
        </span>
      </p>
    </div>
  )

  return (
    <Panel
      title={t('home.api.title')}
      actions={<LinkButton href="/quickstart" variant="ghost" size="sm" icon={<ArrowRightIcon />}>{t('home.api.guide')}</LinkButton>}
    >
      {wide ? (
        <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          {info}
          <CodeTabs code={samples(base, cheapest?.slug ?? 'MODEL')} />
        </div>
      ) : (
        <div className="space-y-4">
          {info}
          <Link to="/quickstart" className="inline-flex items-center gap-1 text-sm text-kumo-link hover:underline">
            {t('home.api.seeExamples')}
            <ArrowRightIcon size={12} />
          </Link>
        </div>
      )}
    </Panel>
  )
}

// ---------------------------------------------------------------- free tokens and packages

function FreeTokenRow({ a }: { a: FreeAllowance }) {
  const { t } = useI18n()
  const left = Math.max(0, a.token_amount - a.tokens_used)
  if (a.topup_needed_nano > 0) {
    return (
      <div className="flex items-start gap-2 rounded-lg border border-dashed border-kumo-line p-3">
        <LockSimpleIcon size={18} className="mt-0.5 shrink-0 text-kumo-subtle" />
        <div className="min-w-0 flex-1">
          <Text size="sm" bold>{a.name}</Text>
          <Text variant="secondary" size="sm">
            {t('freequota.lockedTitle', { total: formatCompact(a.token_amount) })} {t('freequota.topupNeeded', { amount: formatUsd(a.topup_needed_nano) })}
          </Text>
        </div>
        <LinkButton href="/billing" size="sm" variant="secondary">{t('freequota.topupCta')}</LinkButton>
      </div>
    )
  }
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <Text size="sm" bold>{a.name}</Text>
        <Text variant="secondary" size="xs">{t(`freepkg.period.${a.period}`)}</Text>
      </div>
      <Meter
        label={t('freepkg.leftOf', { left: formatNumber(left) })}
        customValue={t('freequota.ofTotal', { total: formatCompact(a.token_amount) })}
        value={a.tokens_used}
        max={Math.max(a.token_amount, 1)}
        showValue
      />
    </div>
  )
}

/** What the free-token and package cards share: the free allowances, the packages the user holds, or the cheapest on offer. */
function useOffers() {
  const free = useQuery({ queryKey: ['free-tokens'], queryFn: () => api<FreeAllowance[]>('/me/free-tokens') })
  const pk = useQuery({ queryKey: ['packages'], queryFn: () => api<PackagesView>('/packages') })
  const freeItems = (free.data ?? [])
    .filter((a) => a.token_amount - a.tokens_used > 0 && (!a.ends_at || Date.parse(a.ends_at) > Date.now()))
    .sort((a, b) => Number(a.topup_needed_nano > 0) - Number(b.topup_needed_nano > 0))
    .slice(0, 3)
  const active = (pk.data?.owned ?? []).filter((p) => p.status === 'active').slice(0, 3)
  const picks = active.length ? [] : (pk.data?.packages ?? []).filter((p) => p.can_buy).sort((a, b) => a.price_nano - b.price_nano).slice(0, 3)
  return { free, freeItems, active, picks }
}

const SectionTitle = ({ icon, children }: { icon: ReactNode; children: ReactNode }) => (
  <p className="flex items-center gap-2 text-sm font-medium text-kumo-strong">{icon}{children}</p>
)

function FreeSection({ loading, items, titled }: { loading: boolean; items: FreeAllowance[]; titled: boolean }) {
  const { t } = useI18n()
  return (
    <div className="space-y-4">
      {titled && <SectionTitle icon={<GiftIcon size={16} />}>{t('home.free.title')}</SectionTitle>}
      {loading ? (
        <div className="flex justify-center py-4"><Loader /></div>
      ) : items.length === 0 ? (
        <Text variant="secondary" size="sm">{t('home.free.empty')}</Text>
      ) : (
        items.map((a) => <FreeTokenRow key={a.package_id} a={a} />)
      )}
      {/* Codes also unlock packages that are not listed, so the box is always offered. */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-kumo-hairline pt-3">
        <Text variant="secondary" size="sm">{t('home.free.redeemHint')}</Text>
        <RedeemDialog />
      </div>
    </div>
  )
}

type OwnedPackage = NonNullable<PackagesView['owned']>[number]
type OfferPackage = NonNullable<PackagesView['packages']>[number]

/** The user's active packages, else the cheapest on offer; null when there is neither. */
function PackageSection({ active, picks, titled }: { active: OwnedPackage[]; picks: OfferPackage[]; titled: boolean }) {
  const { t } = useI18n()
  if (active.length > 0) {
    return (
      <div className="space-y-4">
        {titled && <SectionTitle icon={<PackageIcon size={16} />}>{t('home.offers.active')}</SectionTitle>}
        {active.map((p) => (
          <div key={p.id} className="space-y-1.5">
            <Text size="sm" bold>{p.name}</Text>
            <Meter
              label={t('freepkg.leftOf', { left: formatNumber(p.remaining_tokens) })}
              customValue={t('freequota.ofTotal', { total: formatCompact(p.tokens) })}
              value={p.tokens - p.remaining_tokens}
              max={Math.max(p.tokens, 1)}
              showValue
            />
          </div>
        ))}
        <LinkButton href="/packages" variant="ghost" size="sm" icon={<ArrowRightIcon />}>{t('home.pkg.viewAll')}</LinkButton>
      </div>
    )
  }
  if (picks.length === 0) return null
  return (
    <div className="space-y-3">
      {titled && <SectionTitle icon={<PackageIcon size={16} />}>{t('home.pkg.title')}</SectionTitle>}
      <Text variant="secondary" size="sm">{t('home.pkg.subtitle')}</Text>
      <div className="grid gap-2">
        {picks.map((p) => (
          <Link key={p.id} to="/packages" className="flex items-center justify-between gap-3 transition-colors rounded-lg border border-kumo-line p-3 hover:border-kumo-brand hover:bg-kumo-tint">
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-kumo-strong">{p.name}</span>
              <span className="text-xs text-kumo-subtle">{t('home.pkg.tokens', { n: formatCompact(p.tokens) })} · {t('pkg.days', { n: p.valid_days })}</span>
            </span>
            <span className="shrink-0 font-mono text-base text-kumo-strong">{formatMoney(p.price_nano, p.epoch)}</span>
          </Link>
        ))}
      </div>
      <LinkButton href="/packages" variant="ghost" size="sm" icon={<ArrowRightIcon />}>{t('home.pkg.viewAll')}</LinkButton>
    </div>
  )
}

/**
 * One panel for what saves money: free token quota (and the redeem box), then either the packages the user already
 * holds or, when there are none, the cheapest packages on offer. (The split mode shows the two as separate cards.)
 */
export function OffersCard({ size }: { size: CardSize }) {
  const { t } = useI18n()
  const { free, freeItems, active, picks } = useOffers()
  const packageSection = active.length > 0 || picks.length > 0 ? <PackageSection active={active} picks={picks} titled /> : null
  return (
    <Panel
      title={<span className="inline-flex items-center gap-2"><GiftIcon size={18} />{t('home.offers.title')}</span>}
      actions={freeItems.length > 0 ? <LinkButton href="/free-tokens" variant="ghost" size="sm">{t('home.free.viewAll')}</LinkButton> : undefined}
    >
      <div className={size === 'lg' && packageSection ? 'grid gap-6 md:grid-cols-2' : 'space-y-6'}>
        <FreeSection loading={free.isLoading} items={freeItems} titled />
        {packageSection}
      </div>
    </Panel>
  )
}

/** Split mode: the free token quota on its own. */
export function FreeTokensCard() {
  const { t } = useI18n()
  const { free, freeItems } = useOffers()
  return (
    <Panel
      title={<span className="inline-flex items-center gap-2"><GiftIcon size={18} />{t('home.free.title')}</span>}
      actions={freeItems.length > 0 ? <LinkButton href="/free-tokens" variant="ghost" size="sm">{t('home.free.viewAll')}</LinkButton> : undefined}
    >
      <FreeSection loading={free.isLoading} items={freeItems} titled={false} />
    </Panel>
  )
}

/** Split mode: the packages on their own. */
export function PackagesCard() {
  const { t } = useI18n()
  const { active, picks } = useOffers()
  const section = active.length > 0 || picks.length > 0 ? <PackageSection active={active} picks={picks} titled={false} /> : null
  return (
    <Panel title={<span className="inline-flex items-center gap-2"><PackageIcon size={18} />{t(active.length > 0 ? 'home.offers.active' : 'home.pkg.title')}</span>}>
      {section ?? <Text variant="secondary" size="sm">{t('home.pkg.none')}</Text>}
    </Panel>
  )
}

/** Which card draws what. `steps` only matters for the checklist. */
export function renderHomeCard(id: HomeCard, size: CardSize, steps: SetupStep[]): ReactNode {
  switch (id) {
    case 'setup':
      return <SetupCard steps={steps} />
    case 'balance':
      return <BalanceCard />
    case 'requests':
      return <RequestsCard />
    case 'keys':
      return <KeysCard />
    case 'usage':
      return <UsageCard size={size} />
    case 'activity':
      return <ActivityCard size={size} />
    case 'api':
      return <ApiCard size={size} />
    case 'offers':
      return <OffersCard size={size} />
    case 'free':
      return <FreeTokensCard />
    case 'packages':
      return <PackagesCard />
  }
}
