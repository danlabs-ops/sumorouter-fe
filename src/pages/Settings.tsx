import { nameOf } from '../lib/displayName'
import { Button, Input, Text } from '@cloudflare/kumo'
import { useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { PasswordInput } from '../components/PasswordInput'
import { TwoFactorPanel } from '../components/TwoFactor'
import { ErrorBanner, PageHeader, Panel, useToast } from '../components/ui'
import { useI18n } from '../i18n'
import { post, put } from '../lib/api'
import { useAuth } from '../lib/auth'
import { formatDate } from '../lib/format'

function ProfilePanel() {
  const { t } = useI18n()
  const { me } = useAuth()
  const qc = useQueryClient()
  const toast = useToast()
  const [name, setName] = useState(nameOf(me))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  if (!me) return null
  const dirty = name.trim() !== nameOf(me)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const res = await put<{ name: string }>('/me/profile', { name })
      setName(res.name)
      await qc.invalidateQueries({ queryKey: ['me'] })
      toast.success(t('profile.saved'))
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Panel title={t('profile.title')}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid items-start gap-4 md:grid-cols-2">
          <Input label={t('profile.name')} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder={t('profile.namePlaceholder')} />
          <Input label={t('profile.email')} value={me.email} disabled description={t('profile.emailHint')} />
        </div>
        <Text variant="secondary" size="sm">
          {[t('profile.memberSince', { date: formatDate(me.created_at) }), me.google_linked && t('profile.googleLinked')].filter(Boolean).join(' · ')}
        </Text>
        <ErrorBanner error={error} />
        <div className="flex justify-end">
          <Button type="submit" variant="primary" loading={busy} disabled={!dirty}>{t('common.save')}</Button>
        </div>
      </form>
    </Panel>
  )
}

function PasswordPanel() {
  const { t } = useI18n()
  const { me, acceptToken } = useAuth()
  const toast = useToast()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  if (!me) return null
  if (!me.has_password) {
    return (
      <Panel title={t('password.title')}>
        <Text variant="secondary" size="sm">{t('password.googleOnly')}</Text>
      </Panel>
    )
  }
  const min = me.is_admin ? 10 : 8
  const mismatch = confirm.length > 0 && confirm !== next
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const res = await post<{ token: string }>('/me/password', { current_password: current, new_password: next })
      acceptToken(res.token)
      setCurrent('')
      setNext('')
      setConfirm('')
      toast.success(t('password.changed'))
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Panel title={t('password.title')}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid items-start gap-4 md:grid-cols-3">
          <PasswordInput label={t('password.current')} autoComplete="current-password" required value={current} onChange={setCurrent} />
          <PasswordInput
            label={t('password.new')}
            autoComplete="new-password"
            required
            minLength={min}
            value={next}
            onChange={setNext}
            description={t('users.passwordHint', { n: min })}
          />
          <PasswordInput
            label={t('password.confirm')}
            autoComplete="new-password"
            required
            value={confirm}
            onChange={setConfirm}
            error={mismatch ? t('password.mismatch') : undefined}
          />
        </div>
        <Text variant="secondary" size="sm">{t('password.signsOutOthers')}</Text>
        <ErrorBanner error={error} />
        <div className="flex justify-end">
          <Button type="submit" variant="primary" loading={busy} disabled={!current || next.length < min || next !== confirm}>
            {t('password.submit')}
          </Button>
        </div>
      </form>
    </Panel>
  )
}

/** The signed-in user's own account: profile, password and two-factor authentication. */
export default function Settings() {
  const { t } = useI18n()
  return (
    <>
      <PageHeader title={t('settings.title')} description={t('settings.desc')} />
      <div className="space-y-6">
        <ProfilePanel />
        <PasswordPanel />
        <TwoFactorPanel />
      </div>
    </>
  )
}
