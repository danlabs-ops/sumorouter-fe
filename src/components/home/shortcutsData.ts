import type { ComponentType } from 'react'
import type { MessageKey } from '../../i18n'
import { useSidebarMenu } from '../Layout'

export type ShortcutEntry = { to: string; label: MessageKey; icon: ComponentType<{ className?: string }> }
export type ShortcutSection = { label: MessageKey | null; items: ShortcutEntry[] }

/**
 * The sidebar's menus (as the user arranged them), by section: what the Shortcuts panel and its editor choose from.
 * Collapsible entries are opened into their pages; Home is where the panel already is.
 */
export function useShortcutSections(): ShortcutSection[] {
  const { groups } = useSidebarMenu()
  return groups
    .map((g) => ({ label: g.label, items: g.items.flatMap((i) => i.children ?? [i]).filter((i) => i.to !== '/home') }))
    .filter((g) => g.items.length > 0)
}
