import { Badge, Banner, Button, Dialog, LayerCard, SensitiveInput, Text, useKumoToastManager } from '@cloudflare/kumo'
import { PencilSimpleIcon, WarningCircleIcon, XIcon } from '@phosphor-icons/react'
import { useEffect, useMemo, useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from 'react'
import { useI18n } from '../i18n'
import { useBranding } from '../lib/branding'

type ButtonVariant = ComponentProps<typeof Button>['variant']
type ButtonSize = ComponentProps<typeof Button>['size']

/** Site logo: the uploaded icon (Settings → General) or the built-in mark, plus the site name. `responsive` hides the name on small screens. */
export function Logo({ compact, responsive }: { compact?: boolean; responsive?: boolean }) {
  const { site_name, icon_url } = useBranding()
  return (
    <span className="flex min-w-0 items-center gap-2 font-semibold tracking-tight text-kumo-strong">
      {icon_url ? (
        <img src={icon_url} alt="" className="size-7 shrink-0 rounded-lg object-contain" />
      ) : (
        <svg viewBox="0 0 32 32" className="size-7 shrink-0" aria-hidden>
          <rect width="32" height="32" rx="8" fill="#F6821F" />
          <path d="M9 20.5c0-2.2 1.8-4 4-4h6a2.5 2.5 0 0 0 0-5h-7" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" fill="none" />
          <circle cx="10" cy="11.5" r="2" fill="#fff" />
          <circle cx="22" cy="20.5" r="2" fill="#fff" />
        </svg>
      )}
      {!compact && <span className={`truncate ${responsive ? 'hidden sm:inline' : ''}`}>{site_name}</span>}
    </span>
  )
}

export function PageHeader({ title, titleNote, description, actions }: {
  title: string
  /** Small note beside the title, e.g. the time zone in use. */
  titleNote?: ReactNode
  description?: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="space-y-1">
        {/* No title when the section sits inside another page's tab. */}
        {title && (
          <div className="flex flex-wrap items-baseline gap-x-2">
            <Text variant="heading" size="lg" as="h1">{title}</Text>
            {titleNote}
          </div>
        )}
        {description && <Text variant="secondary">{description}</Text>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  )
}

/** A titled card built on Kumo's LayerCard. */
export function Panel({ title, actions, children, className, flush, footer }: {
  title?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
  /** Remove body padding, e.g. for edge-to-edge tables. */
  flush?: boolean
  /** A strip attached under the body, e.g. a status line. */
  footer?: ReactNode
}) {
  return (
    <LayerCard className={`tbl-edge ${className ?? ''}`}>
      {(title || actions) && (
        <LayerCard.Secondary className="flex min-h-10 items-center justify-between gap-2">
          <span className="font-medium">{title}</span>
          {actions}
        </LayerCard.Secondary>
      )}
      <LayerCard.Primary className={flush ? 'overflow-x-auto p-0' : undefined}>{children}</LayerCard.Primary>
      {footer && <LayerCard.Secondary>{footer}</LayerCard.Secondary>}
    </LayerCard>
  )
}

export function StatCard({ label, value, hint, icon }: { label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode }) {
  return (
    <LayerCard>
      <LayerCard.Primary className="space-y-2">
        <div className="flex items-center justify-between text-kumo-subtle">
          <Text variant="secondary" size="sm">{label}</Text>
          {icon}
        </div>
        <p className="font-mono text-2xl font-semibold text-kumo-strong">{value}</p>
        {hint && <Text variant="secondary" size="xs">{hint}</Text>}
      </LayerCard.Primary>
    </LayerCard>
  )
}

export function ErrorBanner({ error }: { error: unknown }) {
  if (!error) return null
  return (
    <Banner
      variant="error"
      icon={<WarningCircleIcon weight="fill" />}
      description={error instanceof Error ? error.message : String(error)}
    />
  )
}

const STATUS_VARIANT = {
  completed: 'success',
  pending: 'warning',
  failed: 'error',
  expired: 'neutral',
  refunded: 'error',
} as const

export function StatusBadge({ status }: { status: string }) {
  const { t } = useI18n()
  const known = status in STATUS_VARIANT
  const variant = known ? STATUS_VARIANT[status as keyof typeof STATUS_VARIANT] : 'neutral'
  return (
    <Badge variant={variant} appearance="dot">
      {known ? t(`status.${status as keyof typeof STATUS_VARIANT}`) : status}
    </Badge>
  )
}

/** Small wrapper so pages can fire toasts with one call. */
export function useToast() {
  const toasts = useKumoToastManager()
  const { t } = useI18n()
  return useMemo(() => ({
    success: (title: string, description?: string) => toasts.add({ title, description, variant: 'success' }),
    error: (err: unknown) =>
      toasts.add({ title: t('common.error'), description: err instanceof Error ? err.message : String(err), variant: 'error' }),
  }), [toasts, t])
}

/** Kumo dialogs are fixed near the top with overflow hidden; cap the height so the body can scroll instead of being cut off. */
export const DIALOG_FIT = 'flex max-h-[calc(100dvh-4rem)] flex-col p-0 sm:max-h-[calc(100dvh-8rem)]'

/**
 * Dialog content with a fixed header and footer and a scrolling body. Pass
 * `onSubmit` to make the body and footer a form.
 */
export function DialogShell({ title, children, footer, onSubmit }: {
  title: ReactNode
  children: ReactNode
  footer?: ReactNode
  onSubmit?: (e: FormEvent) => void
}) {
  const { t } = useI18n()
  const body = (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6">{children}</div>
      {footer && <div className="flex shrink-0 justify-end gap-2 border-t border-kumo-hairline px-5 py-3 sm:px-6">{footer}</div>}
    </>
  )
  return (
    <>
      <div className="flex shrink-0 items-center justify-between gap-4 border-b border-kumo-hairline px-5 py-3 sm:px-6">
        <Dialog.Title className="text-lg font-semibold">{title}</Dialog.Title>
        <Dialog.Close render={(p) => <Button {...p} variant="ghost" shape="square" size="sm" icon={<XIcon />} aria-label={t('common.close')} />} />
      </div>
      {onSubmit ? <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">{body}</form> : body}
    </>
  )
}

/**
 * True when a dialog is being closed by clicking outside or pressing Escape.
 * Dialogs that show a secret once ignore those: only the close button or
 * "Done" closes them, so the key isn't lost by accident.
 */
export const isImplicitDismiss = (details?: { reason?: string }) => details?.reason === 'outside-press' || details?.reason === 'escape-key'

/** A button that asks for confirmation in a Kumo Dialog before running `onConfirm`. */
export function ConfirmButton({ title, description, confirmLabel, onConfirm, children, variant = 'secondary-destructive', confirmVariant = 'destructive', size = 'sm', icon, disabled, loading }: {
  title: string
  description: ReactNode
  confirmLabel?: string
  onConfirm: () => void
  children?: ReactNode
  variant?: ButtonVariant
  /** The confirm button; destructive unless the action restores something. */
  confirmVariant?: ButtonVariant
  size?: ButtonSize
  icon?: ReactNode
  disabled?: boolean
  /** Spinner on the trigger while the action runs. */
  loading?: boolean
}) {
  const [open, setOpen] = useState(false)
  const { t } = useI18n()
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        render={(p) =>
          children ? (
            <Button {...p} variant={variant} size={size} icon={icon} disabled={disabled} loading={loading}>{children}</Button>
          ) : (
            <Button {...p} variant={variant} size={size} icon={icon} disabled={disabled} loading={loading} shape="square" aria-label={title} />
          )
        }
      />
      <Dialog className="p-6" size="base">
        <div className="mb-3 flex items-start justify-between gap-4">
          <Dialog.Title className="text-lg font-semibold">{title}</Dialog.Title>
          <Dialog.Close render={(p) => <Button {...p} variant="ghost" shape="square" size="sm" icon={<XIcon />} aria-label={t('common.close')} />} />
        </div>
        <Dialog.Description className="text-kumo-subtle">{description}</Dialog.Description>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setOpen(false)}>{t('common.cancel')}</Button>
          <Button
            variant={confirmVariant}
            onClick={() => {
              onConfirm()
              setOpen(false)
            }}
          >
            {confirmLabel ?? t('common.confirm')}
          </Button>
        </div>
      </Dialog>
    </Dialog.Root>
  )
}

/**
 * Write-only secret input. When a value is already stored it shows the masked
 * hint (e.g. `sk-****-a1b2`) with an Edit button instead of an empty field, so
 * admins can tell it is set. `version` changes after a save to return to the
 * masked view.
 */
export function SecretField({ label, hint, value, onChange, description, placeholder, version }: {
  label: string
  hint: string | null | undefined
  value: string
  onChange: (v: string) => void
  description?: ReactNode
  placeholder?: string
  version?: unknown
}) {
  const { t } = useI18n()
  // Editing is tied to the saved value it started from, so a save (new hint or
  // version) returns to the masked view without an effect.
  const [editingFrom, setEditingFrom] = useState<{ hint: unknown; version: unknown } | null>(null)
  const editing = editingFrom?.hint === hint && editingFrom?.version === version
  const setEditing = (on: boolean) => setEditingFrom(on ? { hint, version } : null)
  const box = useRef<HTMLDivElement>(null)
  // Focus the input right after Edit so typing goes straight into it.
  useEffect(() => {
    if (editing) box.current?.querySelector('input')?.focus()
  }, [editing])

  const showMasked = !!hint && !editing
  return (
    <div ref={box} className="space-y-1.5">
      <div className="flex min-h-5 items-center justify-between gap-2">
        <Text size="sm" bold>{label}</Text>
        {hint && editing && (
          <button
            type="button"
            className="text-xs text-kumo-subtle hover:text-kumo-default"
            onClick={() => {
              onChange('')
              setEditing(false)
            }}
          >
            {t('common.cancel')}
          </button>
        )}
      </div>
      {showMasked ? (
        <div className="flex items-center gap-2">
          <div className="flex h-9 min-w-0 flex-1 items-center truncate rounded-lg bg-kumo-recessed px-3 font-mono text-sm text-kumo-strong ring ring-kumo-line">
            {hint}
          </div>
          <Button type="button" icon={<PencilSimpleIcon />} onClick={() => setEditing(true)}>{t('common.edit')}</Button>
        </div>
      ) : (
        <SensitiveInput aria-label={label} placeholder={placeholder} value={value} onValueChange={(v: string) => onChange(v)} />
      )}
      {description && <Text variant="secondary" size="xs">{description}</Text>}
    </div>
  )
}

/** Save button + error shown at the bottom of each section. */
export function SectionSave({ pending, error, dirty }: { pending: boolean; error: unknown; dirty: boolean }) {
  const { t } = useI18n()
  return (
    <div className="mt-5 space-y-3 border-t border-kumo-hairline pt-4">
      <ErrorBanner error={error} />
      <div className="flex items-center justify-end gap-3">
        {dirty && <Text variant="secondary" size="xs">{t('settings.unsaved')}</Text>}
        <Button type="submit" variant="primary" loading={pending} disabled={!dirty}>{t('common.saveChanges')}</Button>
      </div>
    </div>
  )
}
