import { Button } from '@cloudflare/kumo'
import { ArrowDownIcon, ArrowUpIcon, CaretDownIcon, CaretRightIcon, EyeIcon, EyeSlashIcon, LockSimpleIcon } from '@phosphor-icons/react'
import { useEffect, useState, type ComponentType } from 'react'
import { useI18n, type MessageKey } from '../i18n'
import {
  MENU_PRESETS,
  getMenuPrefs,
  groupKey,
  isLockedGroup,
  keepsRequired,
  LOCKED_ITEMS,
  matchesPreset,
  moveGroup,
  moveItem,
  orderGroups,
  orderItems,
  setGroupHidden,
  setItemHidden,
  setMenuPrefs,
  useMenuPrefs,
  type MenuPresetId,
} from '../lib/menuPrefs'
import { EditorNotices } from './EditorNotices'
import { PrefButton, PrefGroup } from './PrefControls'

export interface MenuGroupView {
  label: MessageKey | null
  items: { to: string; label: MessageKey; icon: ComponentType<{ className?: string }> }[]
}

const PRESETS: { id: MenuPresetId; label: MessageKey; desc: MessageKey }[] = [
  { id: 'default', label: 'menued.presetDefault', desc: 'menued.presetDefaultDesc' },
  { id: 'compact', label: 'menued.presetCompact', desc: 'menued.presetCompactDesc' },
  { id: 'developer', label: 'menued.presetDeveloper', desc: 'menued.presetDeveloperDesc' },
]

function EyeButton({ hidden, onClick, label }: { hidden: boolean; onClick: () => void; label: string }) {
  return (
    <Button type="button" variant="ghost" shape="square" size="sm" icon={hidden ? <EyeSlashIcon /> : <EyeIcon />} aria-label={label} aria-pressed={!hidden} title={label} onClick={onClick} />
  )
}

/**
 * The sidebar half of the menu editor: quick layouts, then every section (folded, with a count) holding its pages.
 * What this account can reach is listed; the choice is stored in this browser.
 */
export function SidebarMenuEditor({ groups }: { groups: MenuGroupView[] }) {
  const { t } = useI18n()
  const prefs = useMenuPrefs()
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const [notice, setNotice] = useState<string | null>(null)
  const [undo, setUndo] = useState<(() => void) | null>(null)
  // The "keep one" warning fades by itself.
  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => setNotice(null), 5000)
    return () => clearTimeout(id)
  }, [notice])

  const sections = orderGroups(groups, prefs)
  const movable = sections.filter((g) => !isLockedGroup(g.label)).map((g) => groupKey(g.label))
  const requiredNames = (['nav.apiKeys', 'nav.models', 'nav.usage', 'nav.billing', 'nav.preferences'] as const).map((k) => t(k)).join(', ')
  const requiredReason = t('menuset.required', { names: requiredNames })
  // Would hiding this page, or this whole section, leave none of the required pages showing?
  const blocksItem = (to: string) => !keepsRequired(groups, { ...prefs, hiddenItems: [...prefs.hiddenItems, to] })
  const blocksGroup = (key: string) => !keepsRequired(groups, { ...prefs, hiddenGroups: [...prefs.hiddenGroups, key] })

  const active = PRESETS.find((p) => matchesPreset(p.id, prefs))
  const applyPreset = (id: MenuPresetId) => {
    if (matchesPreset(id, prefs)) return
    const before = getMenuPrefs()
    setMenuPrefs(MENU_PRESETS[id])
    setUndo(() => () => setMenuPrefs(before))
    setNotice(null)
  }

  return (
    <div>
      <EditorNotices notice={notice} onUndo={undo ? () => { undo(); setUndo(null) } : null} />
      <p className="text-sm text-kumo-subtle">{t('menuset.desc')}</p>

      <div className="mt-4 mb-5 space-y-1.5">
        <p className="text-xs font-medium tracking-wide text-kumo-subtle uppercase">{t('menued.presets')}</p>
        <PrefGroup label={t('menued.presets')}>
          {PRESETS.map((p) => (
            <PrefButton key={p.id} active={active?.id === p.id} label={t(p.label)} onClick={() => applyPreset(p.id)}>{t(p.label)}</PrefButton>
          ))}
        </PrefGroup>
        <p className="text-xs text-kumo-subtle">{t(active ? active.desc : 'menued.presetCustomDesc')}{!active && ` (${t('menued.presetCustom')})`}</p>
      </div>

      <div className="space-y-3">
        {sections.map((g) => {
          const key = groupKey(g.label)
          const locked = isLockedGroup(g.label)
          const groupHidden = !locked && prefs.hiddenGroups.includes(key)
          const ordered = orderItems(g, prefs)
          const tos = ordered.map((i) => i.to)
          const shown = ordered.filter((i) => LOCKED_ITEMS.has(i.to) || !prefs.hiddenItems.includes(i.to)).length
          // Home's own section has nothing to fold; the others start folded so the list stays short.
          const expanded = locked || !!open[key]
          const name = g.label ? t(g.label) : ''
          const toggleGroup = () => {
            if (!groupHidden && blocksGroup(key)) return setNotice(requiredReason)
            setNotice(null)
            setGroupHidden(key, !groupHidden, groups)
          }
          return (
            <section key={key} aria-label={g.label ? name : undefined} className="rounded-lg border border-kumo-line">
              {g.label && (
                <div className="flex items-center gap-1 px-2 py-1">
                  <button
                    type="button"
                    aria-expanded={expanded}
                    aria-label={t(expanded ? 'menued.collapse' : 'menued.expand', { name })}
                    onClick={() => setOpen((o) => ({ ...o, [key]: !o[key] }))}
                    className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-1 py-1 text-left hover:bg-kumo-tint"
                  >
                    {expanded ? <CaretDownIcon size={14} className="shrink-0 text-kumo-subtle" /> : <CaretRightIcon size={14} className="shrink-0 text-kumo-subtle" />}
                    <span className="flex min-w-0 flex-col items-start leading-tight">
                      <span className="max-w-full truncate text-xs font-medium tracking-wide text-kumo-subtle uppercase">{name}</span>
                      <span className="text-[11px] text-kumo-subtle">{groupHidden ? t('menued.sectionHidden') : t('menued.sectionCount', { shown, total: ordered.length })}</span>
                    </span>
                  </button>
                  {movable.length > 1 && (
                    <>
                      <Button type="button" variant="ghost" shape="square" size="sm" icon={<ArrowUpIcon />} aria-label={t('menuset.sectionUp', { name })} title={t('menuset.sectionUp', { name })} disabled={movable.indexOf(key) === 0} onClick={() => moveGroup(movable, key, -1)} />
                      <Button type="button" variant="ghost" shape="square" size="sm" icon={<ArrowDownIcon />} aria-label={t('menuset.sectionDown', { name })} title={t('menuset.sectionDown', { name })} disabled={movable.indexOf(key) === movable.length - 1} onClick={() => moveGroup(movable, key, 1)} />
                    </>
                  )}
                  <EyeButton hidden={groupHidden} label={t(groupHidden ? 'menuset.showSection' : 'menuset.hideSection', { name })} onClick={toggleGroup} />
                </div>
              )}
              {expanded && (
                <ul className={`divide-y divide-kumo-hairline ${g.label ? 'border-t border-kumo-hairline' : ''} ${groupHidden ? 'opacity-50' : ''}`}>
                  {ordered.map((item, i) => {
                    const itemLocked = LOCKED_ITEMS.has(item.to)
                    const itemHidden = !itemLocked && prefs.hiddenItems.includes(item.to)
                    const itemName = t(item.label)
                    const toggleItem = () => {
                      if (!itemHidden && blocksItem(item.to)) return setNotice(requiredReason)
                      setNotice(null)
                      setItemHidden(item.to, !itemHidden, groups)
                    }
                    return (
                      <li key={item.to} className="flex items-center gap-2 px-3 py-1.5">
                        <item.icon className={`shrink-0 text-lg ${itemHidden ? 'text-kumo-inactive' : 'text-kumo-subtle'}`} />
                        <span className={`min-w-0 flex-1 truncate text-sm ${itemHidden ? 'text-kumo-subtle line-through' : 'text-kumo-strong'}`}>{itemName}</span>
                        {!itemLocked && ordered.length > 1 && (
                          <>
                            <Button type="button" variant="ghost" shape="square" size="sm" icon={<ArrowUpIcon />} aria-label={t('menuset.up', { name: itemName })} title={t('menuset.up', { name: itemName })} disabled={i === 0} onClick={() => moveItem(key, tos, item.to, -1)} />
                            <Button type="button" variant="ghost" shape="square" size="sm" icon={<ArrowDownIcon />} aria-label={t('menuset.down', { name: itemName })} title={t('menuset.down', { name: itemName })} disabled={i === ordered.length - 1} onClick={() => moveItem(key, tos, item.to, 1)} />
                          </>
                        )}
                        {itemLocked ? (
                          <span className="grid size-8 place-items-center text-kumo-subtle" title={t('menuset.locked')} aria-label={t('menuset.locked')}>
                            <LockSimpleIcon size={16} />
                          </span>
                        ) : (
                          <EyeButton hidden={itemHidden} label={t(itemHidden ? 'menuset.showItem' : 'menuset.hideItem', { name: itemName })} onClick={toggleItem} />
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          )
        })}
      </div>
    </div>
  )
}
