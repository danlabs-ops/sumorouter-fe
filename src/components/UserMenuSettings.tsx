import { Button } from '@cloudflare/kumo'
import { ArrowCounterClockwiseIcon, ArrowDownIcon, ArrowUpIcon, EyeIcon, EyeSlashIcon, LockSimpleIcon, PlusIcon, XIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { useI18n } from '../i18n'
import { useUserMenuAvailable } from '../lib/useUserMenuAvailable'
import {
  LOCKED_USER_ITEMS,
  ORDER_ITEMS,
  addUserMenuItem,
  isDefaultHidden,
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
import { USER_FIXED, USER_LINKS } from './userMenuMeta'

/**
 * The account-menu half of the menu editor: which entries the popup under the avatar shows, and their order.
 * Every entry can be placed anywhere; only Sign out is pinned to the bottom. Stored in this browser.
 */
export function AccountMenuEditor() {
  const { t } = useI18n()
  const hidden = useHiddenUserMenuItems()
  const order = useUserMenuOrder()
  const available = useUserMenuAvailable()
  const [undo, setUndo] = useState<(() => void) | null>(null)
  const [adding, setAdding] = useState(false)
  const dirty = !isDefaultHidden(hidden) || order.some((id, i) => id !== ORDER_ITEMS[i])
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
  const addable = order.filter((id) => available(id) && hidden.includes(id))
  const isInMenu = (id: OrderItem) => available(id) && !hidden.includes(id)

  const reset = () => {
    const before = snapshotUserMenu()
    resetUserMenuEntries()
    setUndo(() => () => restoreUserMenu(before))
  }

  return (
    <div>
      <EditorNotices onUndo={undo ? () => { undo(); setUndo(null) } : null} />
      <p className="mb-4 text-sm text-kumo-subtle">{t('usermenuset.desc')}</p>

      <div className="mb-1 flex items-center justify-between gap-2">
        <p className="text-xs font-medium tracking-wide text-kumo-subtle uppercase">{t('usermenuset.header')}</p>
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
      </div>
      <ul className="mb-5 divide-y divide-kumo-hairline rounded-lg border border-kumo-line">
        {headerIds.map((id) => {
          const m = USER_FIXED[id]
          const off = hidden.includes(id)
          const name = t(m.label)
          return (
            <li key={id} className={`flex items-center gap-2 px-3 py-1.5 ${off ? 'opacity-70' : ''}`}>
              <m.icon className={`shrink-0 text-lg ${off ? 'text-kumo-inactive' : 'text-kumo-subtle'}`} />
              <span className={`min-w-0 flex-1 truncate text-sm ${off ? 'text-kumo-subtle line-through' : 'text-kumo-strong'}`}>{name}</span>
              {eye(id, name)}
            </li>
          )
        })}
      </ul>

      <p className="mb-2 text-xs font-medium tracking-wide text-kumo-subtle uppercase">{t('usermenuset.entries')}</p>
      <ul className="mb-3 divide-y divide-kumo-hairline rounded-lg border border-kumo-line">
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

      <div className="mb-5">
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

      <p className="mb-2 text-xs font-medium tracking-wide text-kumo-subtle uppercase">{t('usermenuset.fixed')}</p>
      <ul className="mb-5 rounded-lg border border-kumo-line">
        <li className="flex items-center gap-2 px-3 py-1.5">
          <SignOut.icon className="shrink-0 text-lg text-kumo-subtle" />
          <span className="min-w-0 flex-1 truncate text-sm text-kumo-strong">{t(SignOut.label)}</span>
          {eye('signout', t(SignOut.label))}
        </li>
      </ul>

      <Button type="button" variant="secondary" icon={<ArrowCounterClockwiseIcon />} disabled={!dirty} onClick={reset}>{t('menuset.reset')}</Button>
    </div>
  )
}
