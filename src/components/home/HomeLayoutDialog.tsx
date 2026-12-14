import { Button, Dialog } from '@cloudflare/kumo'
import { ArrowCounterClockwiseIcon, ArrowDownIcon, ArrowUpIcon, EyeIcon, EyeSlashIcon } from '@phosphor-icons/react'
import { useState, type ReactElement } from 'react'
import { useI18n } from '../../i18n'
import {
  CARD_SIZES,
  getHomeLayout,
  isDefaultLayout,
  moveCard,
  resetHomeLayout,
  setCardHidden,
  setCardSize,
  setHomeLayout,
  sizeOf,
  useHomeLayout,
} from '../../lib/homeLayout'
import { EditorNotices } from '../EditorNotices'
import { PrefButton, PrefGroup } from '../PrefControls'
import { DIALOG_FIT, DialogShell } from '../ui'
import { HOME_CARD_META, SIZE_LABEL } from './homeCardMeta'

/**
 * "Arrange Home": show or hide each card, put them in order, and pick a width where the card has a choice.
 * Everything is stored in this browser.
 */
export function HomeLayoutDialog({ trigger }: { trigger: (props: object) => ReactElement }) {
  const { t } = useI18n()
  const layout = useHomeLayout()
  const [undo, setUndo] = useState<(() => void) | null>(null)

  const reset = () => {
    const before = getHomeLayout()
    resetHomeLayout()
    setUndo(() => () => setHomeLayout(before))
  }

  return (
    <Dialog.Root>
      <Dialog.Trigger render={trigger} />
      <Dialog className={DIALOG_FIT} size="base">
        <DialogShell title={t('homeedit.title')} footer={<Dialog.Close render={(p) => <Button {...p} variant="primary">{t('menuset.done')}</Button>} />}>
          <EditorNotices onUndo={undo ? () => { undo(); setUndo(null) } : null} />
          <p className="mb-4 text-sm text-kumo-subtle">{t('homeedit.desc')}</p>
          <ul className="divide-y divide-kumo-hairline rounded-lg border border-kumo-line">
            {layout.order.map((id, i) => {
              const m = HOME_CARD_META[id]
              const off = layout.hidden.includes(id)
              const name = t(m.label)
              const sizes = CARD_SIZES[id]
              const size = sizeOf(layout, id)
              return (
                <li key={id} className={`flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2 ${off ? 'opacity-70' : ''}`}>
                  <m.icon className={`shrink-0 text-lg ${off ? 'text-kumo-inactive' : 'text-kumo-subtle'}`} />
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-sm ${off ? 'text-kumo-subtle line-through' : 'text-kumo-strong'}`}>{name}</span>
                    {id === 'setup' && <span className="block text-xs text-kumo-subtle">{t('homeedit.setupNote')}</span>}
                  </span>
                  {sizes.length > 1 && (
                    <PrefGroup label={t('homeedit.sizeOf', { name })}>
                      {sizes.map((s) => (
                        <PrefButton key={s} active={size === s} label={`${name}: ${t(SIZE_LABEL[s])}`} onClick={() => setCardSize(id, s)}>{t(SIZE_LABEL[s])}</PrefButton>
                      ))}
                    </PrefGroup>
                  )}
                  <Button type="button" variant="ghost" shape="square" size="sm" icon={<ArrowUpIcon />} aria-label={t('menuset.up', { name })} title={t('menuset.up', { name })} disabled={i === 0} onClick={() => moveCard(id, -1)} />
                  <Button type="button" variant="ghost" shape="square" size="sm" icon={<ArrowDownIcon />} aria-label={t('menuset.down', { name })} title={t('menuset.down', { name })} disabled={i === layout.order.length - 1} onClick={() => moveCard(id, 1)} />
                  <Button
                    type="button"
                    variant="ghost"
                    shape="square"
                    size="sm"
                    icon={off ? <EyeSlashIcon /> : <EyeIcon />}
                    aria-label={t(off ? 'menuset.showItem' : 'menuset.hideItem', { name })}
                    title={t(off ? 'menuset.showItem' : 'menuset.hideItem', { name })}
                    aria-pressed={!off}
                    onClick={() => setCardHidden(id, !off)}
                  />
                </li>
              )
            })}
          </ul>
          <div className="mt-5">
            <Button type="button" variant="secondary" icon={<ArrowCounterClockwiseIcon />} disabled={isDefaultLayout(layout)} onClick={reset}>{t('menuset.reset')}</Button>
          </div>
        </DialogShell>
      </Dialog>
    </Dialog.Root>
  )
}
