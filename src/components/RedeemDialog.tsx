import { Button, Dialog, Input, Text } from '@cloudflare/kumo'
import { TicketIcon } from '@phosphor-icons/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useI18n } from '../i18n'
import { post, type FreePeriod } from '../lib/api'
import { formatBalance, formatCompact, formatUsd } from '../lib/format'
import { DIALOG_FIT, DialogShell, ErrorBanner, useToast } from './ui'

/**
 * Redeem a coupon / voucher code for credit. By default it brings its own button; pass `controlled` to open it from
 * somewhere else (the account menu), in which case no button is drawn.
 */
export function RedeemDialog({ controlled }: { controlled?: { open: boolean; onOpenChange: (open: boolean) => void } } = {}) {
  const { t } = useI18n()
  const toast = useToast()
  const qc = useQueryClient()
  const [innerOpen, setInnerOpen] = useState(false)
  const open = controlled ? controlled.open : innerOpen
  const setOpen = controlled ? controlled.onOpenChange : setInnerOpen
  const [code, setCode] = useState('')
  const redeem = useMutation({
    // A coupon adds credit; a free token package code unlocks its tokens.
    mutationFn: () =>
      post<{ credit_nano: number; balance_nano: number } | { package: { name: string; token_amount: number; period: FreePeriod } }>('/billing/redeem', { code }),
    onSuccess: (res) => {
      if ('package' in res) {
        qc.invalidateQueries({ queryKey: ['free-tokens'] })
        toast.success(t('redeem.packageClaimed', { name: res.package.name }), t(`freepkg.per.${res.package.period}`, { n: formatCompact(res.package.token_amount) }))
        setOpen(false)
        return
      }
      qc.invalidateQueries({ queryKey: ['me'] })
      qc.invalidateQueries({ queryKey: ['transactions'] })
      toast.success(t('redeem.success', { amount: formatUsd(res.credit_nano) }), t('redeem.balance', { amount: formatBalance(res.balance_nano) }))
      setOpen(false)
    },
  })
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(o) => {
        setOpen(o)
        if (o) {
          setCode('')
          redeem.reset()
        }
      }}
    >
      {!controlled && <Dialog.Trigger render={(p) => <Button {...p} variant="secondary" icon={<TicketIcon />}>{t('redeem.button')}</Button>} />}
      <Dialog className={DIALOG_FIT} size="sm">
        <DialogShell
          title={t('redeem.title')}
          onSubmit={(e) => {
            e.preventDefault()
            redeem.mutate()
          }}
          footer={
            <>
              <Button type="button" variant="secondary" onClick={() => setOpen(false)}>{t('common.cancel')}</Button>
              <Button type="submit" variant="primary" loading={redeem.isPending} disabled={code.trim().length < 4}>{t('redeem.submit')}</Button>
            </>
          }
        >
          <div className="space-y-3">
            <Text variant="secondary" size="sm">{t('redeem.desc')}</Text>
            <Input
              label={t('redeem.code')}
              autoFocus
              required
              autoComplete="off"
              spellCheck={false}
              maxLength={32}
              placeholder="PROMO-2026"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              className="font-mono tracking-wider uppercase"
            />
            <ErrorBanner error={redeem.error} />
          </div>
        </DialogShell>
      </Dialog>
    </Dialog.Root>
  )
}
