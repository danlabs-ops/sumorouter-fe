import type { ReactNode } from 'react'

/** A small segmented control: two or three buttons in one outlined group. Shared by the account menu and the settings page. */
export function PrefGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="inline-flex gap-0.5 rounded-lg border border-kumo-line p-0.5">
      {children}
    </div>
  )
}

export function PrefButton({ active, label, onClick, children }: { active: boolean; label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`flex h-7 min-w-9 items-center justify-center gap-1 rounded-md px-2 text-xs font-medium ${active ? 'bg-kumo-brand text-white' : 'text-kumo-subtle hover:bg-kumo-tint hover:text-kumo-default'}`}
    >
      {children}
    </button>
  )
}
