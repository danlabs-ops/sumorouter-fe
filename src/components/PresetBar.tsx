import { Button } from '@cloudflare/kumo'
import { ArrowCounterClockwiseIcon } from '@phosphor-icons/react'
import { useI18n, type MessageKey } from '../i18n'
import { PrefButton, PrefGroup } from './PrefControls'

/**
 * "Quick arrangements" at the top of every editor in the menu dialog: the ready-made choices, what the chosen one does,
 * and, at the right end while the arrangement is the user's own (no choice is active), a button to go back to the default.
 */
export function PresetBar<Id extends string>({ presets, active, onApply, onReset }: {
  presets: { id: Id; label: MessageKey; desc: MessageKey }[]
  /** The preset the current arrangement equals; `undefined` when it is custom. */
  active: Id | undefined
  onApply: (id: Id) => void
  onReset: () => void
}) {
  const { t } = useI18n()
  const current = presets.find((p) => p.id === active)
  return (
    <div className="mb-5 space-y-1.5">
      <p className="text-xs font-medium tracking-wide text-kumo-subtle uppercase">{t('menued.presets')}</p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PrefGroup label={t('menued.presets')}>
          {presets.map((p) => (
            <PrefButton key={p.id} active={active === p.id} label={t(p.label)} onClick={() => onApply(p.id)}>{t(p.label)}</PrefButton>
          ))}
        </PrefGroup>
        {!current && (
          <Button type="button" variant="ghost" size="sm" icon={<ArrowCounterClockwiseIcon />} onClick={onReset}>{t('menuset.reset')}</Button>
        )}
      </div>
      <p className="text-xs text-kumo-subtle">{t(current ? current.desc : 'menued.presetCustomDesc')}{!current && ` (${t('menued.presetCustom')})`}</p>
    </div>
  )
}
