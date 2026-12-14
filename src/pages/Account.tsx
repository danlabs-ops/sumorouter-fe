import { Banner, Button, Input, LayerCard, Link, Loader, Text } from '@cloudflare/kumo'
import { CheckCircleIcon, EnvelopeSimpleIcon, HourglassMediumIcon, LockKeyIcon, UserPlusIcon } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { PasswordInput } from '../components/PasswordInput'
import { Turnstile } from '../components/Turnstile'
import { useAuthMethods } from './Auth'
import { ErrorBanner, Logo } from '../components/ui'
import { useI18n } from '../i18n'
import { post } from '../lib/api'
import { useAuth } from '../lib/auth'

/** Reads `#token=…` once and clears it from the address bar and history. */
function useFragmentToken() {
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token'))
  useEffect(() => {
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname)
  }, [])
  return token
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <div className="flex justify-center"><Logo compact /></div>
      <LayerCard><LayerCard.Primary className="space-y-4">{children}</LayerCard.Primary></LayerCard>
    </div>
  )
}

/**
 * "Check your email": enter the 6-digit code from the email (or click its
 * link), or send a new one. Used after sign-up and when an unverified
 * account signs in.
 */
export function CheckEmail({ email, onBack }: { email: string; onBack?: () => void }) {
  const { t } = useI18n()
  const { acceptToken } = useAuth()
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [resent, setResent] = useState(false)
  const siteKey = useAuthMethods().data?.turnstile_site_key ?? null
  const [captcha, setCaptcha] = useState<string | null>(null)
  const [captchaReset, setCaptchaReset] = useState(0)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const res = await post<{ token?: string; approval_pending?: boolean }>('/auth/verify-email', { email, code })
      if (res.token) {
        acceptToken(res.token)
        navigate('/home', { replace: true })
      } else navigate(res.approval_pending ? '/login?pending=1' : '/login', { replace: true })
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }
  const resend = async () => {
    setError(null)
    try {
      await post('/auth/resend-verification', { email, turnstile_token: captcha })
      setResent(true)
    } catch (err) {
      setError(err)
    } finally {
      setCaptchaReset((n) => n + 1)
    }
  }
  return (
    <Shell>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1 text-center">
          <EnvelopeSimpleIcon size={36} className="mx-auto text-kumo-brand" />
          <Text variant="heading" as="h1">{t('verify.title')}</Text>
          <Text variant="secondary" size="sm">{t('verify.desc', { email })}</Text>
        </div>
        <Input
          label={t('verify.code')}
          autoFocus
          required
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          placeholder="123456"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          className="font-mono tracking-widest"
        />
        {resent && <Banner variant="default" description={t('verify.resent')} />}
        {siteKey && <Turnstile siteKey={siteKey} onToken={setCaptcha} resetKey={captchaReset} />}
        <ErrorBanner error={error} />
        <Button type="submit" variant="primary" loading={busy} disabled={code.length !== 6} className="w-full justify-center">{t('verify.submit')}</Button>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <Button type="button" variant="ghost" size="sm" onClick={resend} disabled={!!siteKey && !captcha}>{t('verify.resend')}</Button>
          {onBack && <Button type="button" variant="ghost" size="sm" onClick={onBack}>{t('mfa.back')}</Button>}
        </div>
      </form>
    </Shell>
  )
}

/** The account exists but an admin must approve it before it can sign in. */
export function ApprovalPending({ onBack }: { onBack?: () => void }) {
  const { t } = useI18n()
  return (
    <Shell>
      <div className="space-y-3 text-center">
        <HourglassMediumIcon size={36} className="mx-auto text-kumo-brand" />
        <Text variant="heading" as="h1">{t('approval.title')}</Text>
        <Text variant="secondary" size="sm">{t('approval.desc')}</Text>
        {onBack && <Button type="button" variant="ghost" size="sm" className="mx-auto" onClick={onBack}>{t('forgot.backToLogin')}</Button>}
      </div>
    </Shell>
  )
}

/** Landing page for the link in the verification email. */
export function VerifyEmail() {
  const { t } = useI18n()
  const { acceptToken } = useAuth()
  const navigate = useNavigate()
  const token = useFragmentToken()
  const [error, setError] = useState<unknown>(null)
  const started = useRef(false)
  useEffect(() => {
    // Once: the token is single-use (and StrictMode runs effects twice in dev).
    if (!token || started.current) return
    started.current = true
    post<{ token?: string; approval_pending?: boolean }>('/auth/verify-email', { token })
      .then((res) => {
        if (res.token) {
          acceptToken(res.token)
          navigate('/home', { replace: true })
        } else navigate(res.approval_pending ? '/login?pending=1' : '/login?verified=1', { replace: true })
      })
      .catch(setError)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])
  if (!token) return <Navigate to="/login" replace />
  return (
    <Shell>
      {error ? (
        <div className="space-y-4 text-center">
          <Text variant="heading" as="h1">{t('verify.failedTitle')}</Text>
          <ErrorBanner error={error} />
          <Link href="/login">{t('auth.login')}</Link>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 py-6">
          <Loader size="lg" />
          <Text variant="secondary">{t('verify.checking')}</Text>
        </div>
      )}
    </Shell>
  )
}

export function ForgotPassword() {
  const { t } = useI18n()
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const siteKey = useAuthMethods().data?.turnstile_site_key ?? null
  const [captcha, setCaptcha] = useState<string | null>(null)
  const [captchaReset, setCaptchaReset] = useState(0)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await post('/auth/forgot-password', { email, turnstile_token: captcha })
      setSent(true)
    } catch (err) {
      setError(err)
      setCaptchaReset((n) => n + 1)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shell>
      {sent ? (
        <div className="space-y-3 text-center">
          <EnvelopeSimpleIcon size={36} className="mx-auto text-kumo-brand" />
          <Text variant="heading" as="h1">{t('forgot.sentTitle')}</Text>
          <Text variant="secondary" size="sm">{t('forgot.sentDesc', { email })}</Text>
          <Link href="/login">{t('forgot.backToLogin')}</Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1 text-center">
            <LockKeyIcon size={32} className="mx-auto text-kumo-brand" />
            <Text variant="heading" as="h1">{t('forgot.title')}</Text>
            <Text variant="secondary" size="sm">{t('forgot.desc')}</Text>
          </div>
          <Input label={t('auth.email')} type="email" required autoFocus autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t('auth.emailPlaceholder')} />
          {siteKey && <Turnstile siteKey={siteKey} onToken={setCaptcha} resetKey={captchaReset} />}
          <ErrorBanner error={error} />
          <Button type="submit" variant="primary" loading={busy} disabled={!!siteKey && !captcha} className="w-full justify-center">{t('forgot.submit')}</Button>
          <div className="text-center text-sm"><Link href="/login">{t('forgot.backToLogin')}</Link></div>
        </form>
      )}
    </Shell>
  )
}

/** Landing page for the link in the reset email. */
export function ResetPassword() {
  const { t } = useI18n()
  const token = useFragmentToken()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const mismatch = confirm !== '' && confirm !== password
  if (!token && !done) return <Navigate to="/forgot-password" replace />
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (mismatch) return
    setBusy(true)
    setError(null)
    try {
      await post('/auth/reset-password', { token, password })
      setDone(true)
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shell>
      {done ? (
        <div className="space-y-3 text-center">
          <CheckCircleIcon size={36} weight="fill" className="mx-auto text-kumo-success" />
          <Text variant="heading" as="h1">{t('reset.doneTitle')}</Text>
          <Text variant="secondary" size="sm">{t('reset.doneDesc')}</Text>
          <Link href="/login">{t('auth.login')}</Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1 text-center">
            <Text variant="heading" as="h1">{t('reset.title')}</Text>
            <Text variant="secondary" size="sm">{t('reset.desc')}</Text>
          </div>
          <PasswordInput label={t('reset.newPassword')} autoComplete="new-password" minLength={8} value={password} onChange={setPassword} description={t('auth.passwordHint')} />
          <PasswordInput label={t('setup.confirm')} autoComplete="new-password" value={confirm} onChange={setConfirm} error={mismatch ? t('setup.mismatch') : undefined} />
          <ErrorBanner error={error} />
          <Button type="submit" variant="primary" loading={busy} disabled={mismatch || password.length < 8} className="w-full justify-center">{t('reset.submit')}</Button>
        </form>
      )}
    </Shell>
  )
}

/** Landing page for an admin's invitation: choose a password (and name), then sign in. */
export function AcceptInvite() {
  const { t } = useI18n()
  const { acceptToken } = useAuth()
  const navigate = useNavigate()
  const token = useFragmentToken()
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const mismatch = confirm !== '' && confirm !== password
  if (!token) return <Navigate to="/login" replace />
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (mismatch) return
    setBusy(true)
    setError(null)
    try {
      const res = await post<{ token?: string }>('/auth/accept-invite', { token, password, name: name.trim() || undefined })
      if (res.token) {
        acceptToken(res.token)
        navigate('/home', { replace: true })
      } else navigate('/login', { replace: true })
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shell>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1 text-center">
          <UserPlusIcon size={36} className="mx-auto text-kumo-brand" />
          <Text variant="heading" as="h1">{t('invite.title')}</Text>
          <Text variant="secondary" size="sm">{t('invite.desc')}</Text>
        </div>
        <Input label={t('auth.name')} autoComplete="name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} description={t('invite.nameHint')} />
        <PasswordInput label={t('auth.password')} autoComplete="new-password" minLength={8} value={password} onChange={setPassword} description={t('auth.passwordHint')} />
        <PasswordInput label={t('setup.confirm')} autoComplete="new-password" value={confirm} onChange={setConfirm} error={mismatch ? t('setup.mismatch') : undefined} />
        <ErrorBanner error={error} />
        <Button type="submit" variant="primary" loading={busy} disabled={mismatch || password.length < 8} className="w-full justify-center">{t('invite.submit')}</Button>
      </form>
    </Shell>
  )
}
