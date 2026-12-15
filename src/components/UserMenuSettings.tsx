import { useAuth } from '../lib/auth'
import { nameOf } from '../lib/displayName'
import { Button } from '@cloudflare/kumo'
import { ArrowDownIcon, ArrowUpIcon, EyeIcon, EyeSlashIcon, LockSimpleIcon, PlusIcon, XIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { useI18n, type MessageKey } from '../i18n'
import { useUserMenuAvailable } from '../lib/useUserMenuAvailable'
import {
  LOCKED_USER_ITEMS,
  applyUserMenuPreset,
  matchesUserMenuPreset,
  type UserMenuPresetId,
  addUserMenuItem,
  moveUserMenuItem,
  resetUserMenuEntries,
  restoreUserMenu,
  setUserMenuItemHidden,
  setUserMenuItemsHidden,
  snapshotUserMenu,
  useHiddenUserMenuItems,
  useUserMenuOrder,
  type LinkItem,
  type OrderItem,
  type UserMenuItem,
} from '../lib/userMenuPrefs'
import { EditorNotices } from './EditorNotices'
import { FoldSection } from './FoldSection'
import { PresetBar } from './PresetBar'
import { USER_FIXED, USER_LINKS } from './userMenuMeta'

const PRESETS: { id: UserMenuPresetId; label: MessageKey; desc: MessageKey }[] = [
  { id: 'default', label: 'menued.presetDefault', desc: 'usermenuset.presetDefaultDesc' },
  { id: 'compact', label: 'menued.presetCompact', desc: 'usermenuset.presetCompactDesc' },
  { id: 'developer', label: 'menued.presetDeveloper', desc: 'usermenuset.presetDeveloperDesc' },
]

/**
 * The account-menu half of the menu editor: which entries the popup under the avatar shows, and their order.
 * Every entry can be placed anywhere; only Sign out is pinned to the bottom. Stored in this browser.
 */
export function AccountMenuEditor() {
  const { t } = useI18n()
  const { me } = useAuth()
  const hidden = useHiddenUserMenuItems()
  const order = useUserMenuOrder()
  const available = useUserMenuAvailable()
  const [undo, setUndo] = useState<(() => void) | null>(null)
  const [adding, setAdding] = useState(false)
  const meta = (id: UserMenuItem) => (id in USER_LINKS ? USER_LINKS[id as LinkItem] : USER_FIXED[id as keyof typeof USER_FIXED])

  const eye = (id: UserMenuItem, name: string) => {
    const off = hidden.includes(id)
    const label = t(off ? 'menuset.showItem' : 'menuset.hideItem', { name })
    return LOCKED_USER_ITEMS.has(id) ? (
      <span className="grid size-8 place-items-center text-kumo-subtle" title={t('menuset.locked')} aria-label={t('menuset.locked')}>
        <LockSimpleIcon size={16} />
      </span>
    ) : (
      <Button type="button" variant="ghost" shape="square" size="sm" icon={off ? <EyeSlashIcon /> : <EyeIcon />} aria-label={label} title={label} aria-pressed={!off} onClick={() => setUserMenuItemHidden(id, !off)} />
    )
  }

  const SignOut = USER_FIXED.signout
  // Name, email and balance can be switched off one at a time or all together: the heading's button does all three.
  const headerIds = ['name', 'email', 'balance'] as const
  const headerAllHidden = headerIds.every((id) => hidden.includes(id))
  const headerLabel = t(headerAllHidden ? 'usermenuset.showHeader' : 'usermenuset.hideHeader')
  // The list holds only what is in the menu; everything else waits behind the Add button.
  const inMenu = order.filter((id) => available(id) && !hidden.includes(id))
  // Appearance is the entry people look for most, so it leads the list; the rest keep the menu's order.
  const addable = order
    .filter((id) => available(id) && hidden.includes(id))
    .sort((x, y) => Number(y === 'appearance') - Number(x === 'appearance'))
  const isInMenu = (id: OrderItem) => available(id) && !hidden.includes(id)

  const activePreset = PRESETS.find((p) => matchesUserMenuPreset(p.id, hidden, order))
  const applyPreset = (id: UserMenuPresetId) => {
    if (matchesUserMenuPreset(id, hidden, order)) return
    const before = snapshotUserMenu()
    applyUserMenuPreset(id)
    setUndo(() => () => restoreUserMenu(before))
  }

  const reset = () => {
    const before = snapshotUserMenu()
    resetUserMenuEntries()
    setUndo(() => () => restoreUserMenu(before))
  }

  return (
    <div>
      <EditorNotices onUndo={undo ? () => { undo(); setUndo(null) } : null} />
      <p className="mb-4 text-sm text-kumo-subtle">{t('usermenuset.desc')}</p>

      <PresetBar presets={PRESETS} active={activePreset?.id} onApply={applyPreset} onReset={reset} />

      <FoldSection
        className="mb-3"
        title={t('usermenuset.header')}
        count={t('menued.sectionCount', { shown: headerIds.filter((id) => !hidden.includes(id)).length, total: headerIds.length })}
        actions={
        <Button
          type="button"
          variant="ghost"
          shape="square"
          size="sm"
          icon={headerAllHidden ? <EyeSlashIcon /> : <EyeIcon />}
          aria-label={headerLabel}
          title={headerLabel}
          aria-pressed={!headerAllHidden}
          onClick={() => setUserMenuItemsHidden([...headerIds], !headerAllHidden)}
        />
        }
      >
      <ul className="divide-y divide-kumo-hairline">
        {headerIds.map((id) => {
          const m = USER_FIXED[id]
          const off = hidden.includes(id)
          const name = t(m.label)
          return (
            <li key={id} className={`flex items-center gap-2 px-3 py-1.5 ${off ? 'opacity-70' : ''}`}>
              <m.icon className={`shrink-0 text-lg ${off ? 'text-kumo-inactive' : 'text-kumo-subtle'}`} />
              <span className="min-w-0 flex-1">
                <span className={`block truncate text-sm ${off ? 'text-kumo-subtle line-through' : 'text-kumo-strong'}`}>{name}</span>
                {id === 'balance' && <span className="block text-xs text-kumo-subtle">{t(off ? 'usermenuset.balanceInBar' : 'usermenuset.balanceInMenu')}</span>}
                {id === 'name' && !nameOf(me) && <span className="block text-xs text-kumo-subtle">{t('usermenuset.nameEmpty')}</span>}
              </span>
              {eye(id, name)}
            </li>
          )
        })}
      </ul>
      </FoldSection>

      <FoldSection
        className="mb-3"
        defaultOpen
        title={t('usermenuset.entries')}
        count={t('menued.sectionCount', { shown: inMenu.length, total: order.filter((id) => available(id)).length })}
      >
      <ul className="divide-y divide-kumo-hairline">
        {inMenu.map((id: OrderItem, i) => {
          const m = meta(id)
          const name = t(m.label)
          const locked = LOCKED_USER_ITEMS.has(id)
          return (
            <li key={id} className="flex items-center gap-2 px-3 py-1.5">
              <m.icon className="shrink-0 text-lg text-kumo-subtle" />
              <span className="min-w-0 flex-1 truncate text-sm text-kumo-strong">{name}</span>
              <Button type="button" variant="ghost" shape="square" size="sm" icon={<ArrowUpIcon />} aria-label={t('menuset.up', { name })} title={t('menuset.up', { name })} disabled={i === 0} onClick={() => moveUserMenuItem(id, -1, isInMenu)} />
              <Button type="button" variant="ghost" shape="square" size="sm" icon={<ArrowDownIcon />} aria-label={t('menuset.down', { name })} title={t('menuset.down', { name })} disabled={i === inMenu.length - 1} onClick={() => moveUserMenuItem(id, 1, isInMenu)} />
              {locked ? (
                <span className="grid size-8 place-items-center text-kumo-subtle" title={t('menuset.locked')} aria-label={t('menuset.locked')}>
                  <LockSimpleIcon size={16} />
                </span>
              ) : (
                <Button type="button" variant="ghost" shape="square" size="sm" icon={<XIcon />} aria-label={t('usermenuset.remove', { name })} title={t('usermenuset.remove', { name })} onClick={() => setUserMenuItemHidden(id, true)} />
              )}
            </li>
          )
        })}
      </ul>

      <div className="border-t border-kumo-hairline p-2">
        <Button
          type="button"
          variant="secondary"
          icon={<PlusIcon />}
          aria-expanded={adding && addable.length > 0}
          disabled={addable.length === 0}
          title={addable.length === 0 ? t('usermenuset.nothingToAdd') : undefined}
          onClick={() => setAdding((a) => !a)}
        >
          {t('usermenuset.add')}
        </Button>
        {adding && addable.length > 0 && (
          <div className="mt-2">
            <p className="mb-1 text-xs text-kumo-subtle">{t('usermenuset.addHint')}</p>
            <ul className="divide-y divide-kumo-hairline rounded-lg border border-kumo-line">
              {addable.map((id) => {
                const m = meta(id)
                const name = t(m.label)
                return (
                  <li key={id} className="flex items-center gap-2 px-3 py-1.5">
                    <m.icon className="shrink-0 text-lg text-kumo-subtle" />
                    <span className="min-w-0 flex-1 truncate text-sm text-kumo-strong">{name}</span>
                    <Button type="button" size="sm" variant="secondary" aria-label={t('usermenuset.addOne', { name })} onClick={() => addUserMenuItem(id, inMenu)}>{t('usermenuset.addEntry')}</Button>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </div>

      </FoldSection>

      <FoldSection defaultOpen title={t('usermenuset.fixed')} count={t('menued.sectionCount', { shown: 1, total: 1 })}>
      <ul>
        <li className="flex items-center gap-2 px-3 py-1.5">
          <SignOut.icon className="shrink-0 text-lg text-kumo-subtle" />
          <span className="min-w-0 flex-1 truncate text-sm text-kumo-strong">{t(SignOut.label)}</span>
          {eye('signout', t(SignOut.label))}
        </li>
      </ul>
      </FoldSection>
    </div>
  )
}
