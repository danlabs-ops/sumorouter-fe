import { CaretDownIcon, CaretRightIcon } from '@phosphor-icons/react'
import { useState, type ReactNode } from 'react'
import { useI18n } from '../i18n'

/**
 * A section of an editor in the menu dialog that folds up from its header, as the sidebar's sections do: a caret, the
 * title with a short count under it, and room on the right for the section's own buttons. The list inside has no border
 * of its own; the section draws it.
 */
export function FoldSection({ title, count, defaultOpen = false, actions, children, className = '' }: {
  title: string
  /** A short line under the title, e.g. "2 of 3 shown". */
  count?: string
  defaultOpen?: boolean
  actions?: ReactNode
  children: ReactNode
  className?: string
}) {
  const { t } = useI18n()
  const [open, setOpen] = useState(defaultOpen)
  return (
    <section aria-label={title} className={`rounded-lg border border-kumo-line ${className}`}>
      <div className="flex items-center gap-1 px-2 py-1">
        <button
          type="button"
          aria-expanded={open}
          aria-label={t(open ? 'menued.collapse' : 'menued.expand', { name: title })}
          onClick={() => setOpen((o) => !o)}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-1 py-1 text-left hover:bg-kumo-tint"
        >
          {open ? <CaretDownIcon size={14} className="shrink-0 text-kumo-subtle" /> : <CaretRightIcon size={14} className="shrink-0 text-kumo-subtle" />}
          <span className="flex min-w-0 flex-col items-start leading-tight">
            <span className="max-w-full truncate text-xs font-medium tracking-wide text-kumo-subtle uppercase">{title}</span>
            {count && <span className="text-[11px] text-kumo-subtle">{count}</span>}
          </span>
        </button>
        {actions}
      </div>
      {open && <div className="border-t border-kumo-hairline">{children}</div>}
    </section>
  )
}
