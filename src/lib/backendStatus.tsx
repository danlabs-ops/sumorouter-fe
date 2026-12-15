import { Button, Text } from '@cloudflare/kumo'
import { QueryCache, useQueryClient } from '@tanstack/react-query'
import { Component, useCallback, useEffect, useState, useSyncExternalStore, type ErrorInfo, type ReactNode } from 'react'
import { LanguageMenu, ThemeToggle } from '../components/Layout'
import { Logo } from '../components/ui'
import { applyDefaultLang, useI18n } from '../i18n'
import { ApiError } from './api'

/**
 * Handles "the backend can't be reached" without touching `api()` or the auth
 * flow. Self-contained: it watches React Query's cache for failures that mean
 * the server is down, and shows a full-page notice *instead of* the app, so
 * the router never bounces a signed-in user to /login and the URL is kept.
 *
 * Only failures that are certainly an outage count:
 *  - the request never got an answer (`fetch` throws a TypeError), or
 *  - a proxy answered 500/502/503/504 with no message of its own. A backend that
 *    is up reports its own errors as JSON with a message (e.g. a 502 when the
 *    AI provider has problems), and those are left to the page as before.
 * Successful (2xx) and 4xx responses never trigger it.
 */

// ---- tiny external store -------------------------------------------------

let down = false
const listeners = new Set<() => void>()
const setDown = (next: boolean) => {
  if (down === next) return
  down = next
  listeners.forEach((l) => l())
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

// ---- detection -------------------------------------------------------------

// 500 is included because the dev proxy (Vite) answers 500 when the backend refuses connections.
const PROXY_STATUS_TEXT = new Set(['internal server error', 'bad gateway', 'service unavailable', 'gateway timeout'])

/** True when the error means the server could not be reached or a proxy gave up. */
export function isBackendDown(error: unknown): boolean {
  if (error instanceof ApiError) {
    if (error.status !== 500 && error.status !== 502 && error.status !== 503 && error.status !== 504) return false
    const msg = error.message.trim().toLowerCase()
    // `api()` falls back to the HTTP status text when the body has no JSON error.
    return msg === '' || PROXY_STATUS_TEXT.has(msg)
  }
  // fetch() rejects with a TypeError when the network or the server is unreachable.
  return error instanceof TypeError
}

/** Pass as `queryCache` to the QueryClient. */
export const backendQueryCache = new QueryCache({
  onError: (error) => {
    if (isBackendDown(error)) setDown(true)
  },
  onSuccess: () => setDown(false),
})

// ---- recovery probe ----------------------------------------------------------

/** One cheap, unauthenticated request: true when the backend answers at all. */
async function probe(): Promise<boolean> {
  try {
    const res = await fetch('/api/branding', { cache: 'no-store' })
    // A proxy's own error page is not JSON; a live backend's errors are.
    if (res.status >= 500 && !(res.headers.get('content-type') ?? '').includes('json')) return false
    return true
  } catch {
    return false
  }
}

/** Waits 3s, 6s, 12s, 24s, then 30s between automatic checks while the notice is shown. */
const nextDelay = (attempt: number) => Math.min(3000 * 2 ** attempt, 30_000)

// ---- UI ----------------------------------------------------------------------

const TEXT = {
  id: {
    title: 'Layanan sedang tidak dapat dihubungi',
    body: 'Server tidak merespons. Akun dan datamu aman — coba lagi dalam beberapa saat.',
    auto: 'Kami mencoba menghubungkan kembali secara otomatis.',
    still: 'Server masih belum merespons.',
    retry: 'Coba lagi',
    crashTitle: 'Terjadi kesalahan pada halaman',
    crashBody: 'Muat ulang halaman untuk melanjutkan.',
    reload: 'Muat ulang',
  },
  en: {
    title: 'The service is unreachable right now',
    body: "The server isn't responding. Your account and data are safe — please try again in a moment.",
    auto: "We're trying to reconnect automatically.",
    still: 'The server still is not responding.',
    retry: 'Try again',
    crashTitle: 'Something went wrong on this page',
    crashBody: 'Reload the page to continue.',
    reload: 'Reload',
  },
} as const

function Notice({ title, body, hint, action, onAction, busy }: {
  title: string
  body: string
  hint?: string
  action: string
  onAction: () => void
  busy?: boolean
}) {
  return (
    <div className="relative grid min-h-screen place-items-center bg-kumo-recessed p-6">
      <div className="absolute right-4 top-4 flex items-center gap-2">
        <LanguageMenu />
        <ThemeToggle />
      </div>
      <div className="flex max-w-md flex-col items-center gap-4 text-center">
        <Logo />
        <Text variant="heading2" as="h1">{title}</Text>
        <Text variant="secondary">{body}</Text>
        <Button variant="primary" onClick={onAction} disabled={busy}>{busy ? '…' : action}</Button>
        {hint && <Text variant="secondary" size="xs">{hint}</Text>}
      </div>
    </div>
  )
}

/** Shows the outage notice in place of `children` while the backend is down. */
export function BackendGate({ children }: { children: ReactNode }) {
  const isDown = useSyncExternalStore(subscribe, () => down)
  const qc = useQueryClient()
  const { lang } = useI18n()
  const [checking, setChecking] = useState(false)
  const [failedOnce, setFailedOnce] = useState(false)
  const tx = TEXT[lang]

  // While the server is out, default to English unless the visitor picked a language
  // themselves (not saved, so the site's own default returns once it is back).
  useEffect(() => {
    if (isDown) applyDefaultLang('en')
  }, [isDown])

  const check = useCallback(async () => {
    setChecking(true)
    const ok = await probe()
    setChecking(false)
    if (ok) {
      setFailedOnce(false)
      setDown(false)
      void qc.refetchQueries({ predicate: (q) => q.state.status === 'error' })
    }
    return ok
  }, [qc])

  // Check again on its own, with a growing pause, until the server answers.
  useEffect(() => {
    if (!isDown) return
    let timer: ReturnType<typeof setTimeout>
    let stopped = false
    const schedule = (attempt: number) => {
      timer = setTimeout(async () => {
        const ok = await check()
        if (!ok && !stopped) schedule(attempt + 1)
      }, nextDelay(attempt))
    }
    schedule(0)
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [isDown, check])

  if (!isDown) return children

  const retry = async () => {
    if (!(await check())) setFailedOnce(true)
  }
  return (
    <Notice
      title={tx.title}
      body={tx.body}
      hint={failedOnce ? tx.still : tx.auto}
      action={tx.retry}
      onAction={retry}
      busy={checking}
    />
  )
}

/** Last resort for a render crash, so the screen is never left blank. */
export class CrashBoundary extends Component<{ children: ReactNode }, { crashed: boolean }> {
  state = { crashed: false }
  static getDerivedStateFromError() {
    return { crashed: true }
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack)
  }
  render() {
    if (!this.state.crashed) return this.props.children
    return <CrashNotice />
  }
}

function CrashNotice() {
  const { lang } = useI18n()
  const tx = TEXT[lang]
  return <Notice title={tx.crashTitle} body={tx.crashBody} action={tx.reload} onAction={() => location.reload()} />
}
