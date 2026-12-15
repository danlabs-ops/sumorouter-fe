import { Button, DropdownMenu } from '@cloudflare/kumo'
import { ArrowDownIcon, ArrowUpIcon, CaretDownIcon, DotsThreeVerticalIcon, EyeIcon, EyeSlashIcon, HandWavingIcon, LinkSimpleIcon, MegaphoneIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { useI18n, type MessageKey } from '../../i18n'
import {
  CARD_SIZES,
  type CardSize,
  HOME_PRESETS,
  cardInMode,
  matchesHomePreset,
  type HomePresetId,
  getHomeLayout,
  moveCard,
  resetHomeLayout,
  setCardHidden,
  setCardSize,
  setHomeLayout,
  setOffersSplit,
  setWelcomeHidden,
  sizeOf,
  useHomeLayout,
} from '../../lib/homeLayout'
import { setShortcutsVisible, useShortcutsVisible } from '../../lib/menuPrefs'
import { useMediaQuery } from '../../lib/useMediaQuery'
import { EditorNotices } from '../EditorNotices'
import { PrefButton, PrefGroup } from '../PrefControls'
import { FoldSection } from '../FoldSection'
import { PresetBar } from '../PresetBar'
import { HOME_CARD_META, SIZE_LABEL } from './homeCardMeta'

const PRESETS: { id: HomePresetId; label: MessageKey; desc: MessageKey }[] = [
  { id: 'default', label: 'menued.presetDefault', desc: 'homeedit.presetDefaultDesc' },
  { id: 'compact', label: 'menued.presetCompact', desc: 'homeedit.presetCompactDesc' },
  { id: 'developer', label: 'menued.presetDeveloper', desc: 'homeedit.presetDeveloperDesc' },
]

/**
 * "Arrange Home", as the third tab of the menu editor: show or hide each card, put them in order, and pick a width
 * where the card has a choice. Everything is stored in this browser.
 */
export function HomeLayoutEditor() {
  const { t } = useI18n()
  const layout = useHomeLayout()
  const shortcutsOn = useShortcutsVisible()
  // Only the cards the current mode shows: one Free tokens & packages card, or the two separate ones.
  const cards = layout.order.filter((id) => cardInMode(layout.offersSplit, id))
  const [undo, setUndo] = useState<(() => void) | null>(null)

  const activePreset = PRESETS.find((p) => matchesHomePreset(p.id, layout))
  const applyPreset = (id: HomePresetId) => {
    if (matchesHomePreset(id, layout)) return
    const before = getHomeLayout()
    setHomeLayout(HOME_PRESETS[id])
    setUndo(() => () => setHomeLayout(before))
  }

  const reset = () => {
    const before = getHomeLayout()
    resetHomeLayout()
    setUndo(() => () => setHomeLayout(before))
  }

  const phone = useMediaQuery('(max-width: 767px)')
  const pageParts = [
    { key: 'welcome', icon: HandWavingIcon, name: t('homeedit.welcome'), note: t('homeedit.welcomeNote'), on: !layout.welcomeHidden, set: (on: boolean) => setWelcomeHidden(!on) },
    { key: 'shortcuts', icon: LinkSimpleIcon, name: t('homeedit.shortcuts'), note: t('homeedit.shortcutsNote'), on: shortcutsOn, set: setShortcutsVisible },
    // Always there: listed so the page's parts are all in one place, but it can't be hidden or moved.
    { key: 'announcements', icon: MegaphoneIcon, name: t('homeedit.announcements'), note: t('homeedit.announcementsNote'), on: true, set: null },
  ].filter((r) => !(phone && r.key === 'shortcuts')) // the Shortcuts panel never shows on a phone

  return (
    <div>
    <EditorNotices onUndo={undo ? () => { undo(); setUndo(null) } : null} />
    <p className="mb-4 text-sm text-kumo-subtle">{t('homeedit.desc')}</p>
    <PresetBar presets={PRESETS} active={activePreset?.id} onApply={applyPreset} onReset={reset} />
    <FoldSection
      className="mb-3"
      title={t('homeedit.sectionParts')}
      count={t('menued.sectionCount', { shown: pageParts.filter((r) => r.on).length, total: pageParts.length })}
    >
    <ul className="divide-y divide-kumo-hairline">
      {pageParts.map((r) => (
        <li key={r.key} className={`flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2 ${r.on ? '' : 'opacity-70'}`}>
          <r.icon className={`shrink-0 text-lg ${r.on ? 'text-kumo-subtle' : 'text-kumo-inactive'}`} />
          <span className="min-w-0 flex-1">
            <span className={`block truncate text-sm ${r.on ? 'text-kumo-strong' : 'text-kumo-subtle line-through'}`}>{r.name}</span>
            <span className="block text-xs text-kumo-subtle">{r.note}</span>
          </span>
          {r.set && (
            <Button
              type="button"
              variant="ghost"
              shape="square"
              size="sm"
              icon={r.on ? <EyeIcon /> : <EyeSlashIcon />}
              aria-label={t(r.on ? 'menuset.hideItem' : 'menuset.showItem', { name: r.name })}
              title={t(r.on ? 'menuset.hideItem' : 'menuset.showItem', { name: r.name })}
              aria-pressed={r.on}
              onClick={() => r.set(!r.on)}
            />
          )}
        </li>
      ))}
    </ul>
    </FoldSection>
    <FoldSection
      defaultOpen
      title={t('homeedit.sectionCards')}
      count={t('menued.sectionCount', { shown: cards.filter((id) => !layout.hidden.includes(id)).length, total: cards.length })}
    >
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-kumo-hairline px-3 py-2">
      <span className="min-w-0 flex-1">
        <span className="block text-sm text-kumo-strong">{t('homeedit.offersMode')}</span>
        <span className="block text-xs text-kumo-subtle">{t('homeedit.offersModeNote')}</span>
      </span>
      <PrefGroup label={t('homeedit.offersMode')}>
        <PrefButton active={!layout.offersSplit} label={t('homeedit.offersMerged')} onClick={() => setOffersSplit(false)}>{t('homeedit.offersMerged')}</PrefButton>
        <PrefButton active={layout.offersSplit} label={t('homeedit.offersSplit')} onClick={() => setOffersSplit(true)}>{t('homeedit.offersSplit')}</PrefButton>
      </PrefGroup>
    </div>
    <ul className="divide-y divide-kumo-hairline">
      {cards.map((id, i) => {
        const m = HOME_CARD_META[id]
        const off = layout.hidden.includes(id)
        const name = t(m.label)
        const sizes = CARD_SIZES[id]
        const size = sizeOf(layout, id)
        const eye = (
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
        )
        // A phone: one slim line per card. The size is a small menu, the eye stays one tap away, and moving up or down is in "⋮".
        if (phone) {
          return (
            <li key={id} className={`flex items-center gap-2 px-3 py-1.5 ${off ? 'opacity-70' : ''}`}>
              <m.icon className={`shrink-0 text-lg ${off ? 'text-kumo-inactive' : 'text-kumo-subtle'}`} />
              <span className="min-w-0 flex-1">
                <span className={`block truncate text-sm ${off ? 'text-kumo-subtle line-through' : 'text-kumo-strong'}`}>{name}</span>
                {id === 'setup' && <span className="block truncate text-xs text-kumo-subtle">{t('homeedit.setupNote')}</span>}
              </span>
              {sizes.length > 1 && (
                <DropdownMenu>
                  <DropdownMenu.Trigger
                    render={
                      <Button type="button" variant="secondary" size="sm" aria-label={t('homeedit.sizeOf', { name })}>
                        {t(SIZE_LABEL[size])}
                        <CaretDownIcon className="ml-1" />
                      </Button>
                    }
                  />
                  <DropdownMenu.Content align="end" sideOffset={6}>
                    <DropdownMenu.RadioGroup value={size} onValueChange={(v: CardSize) => setCardSize(id, v)}>
                      {sizes.map((s) => (
                        <DropdownMenu.RadioItem key={s} value={s} closeOnClick>
                          {t(SIZE_LABEL[s])}
                          <DropdownMenu.RadioItemIndicator />
                        </DropdownMenu.RadioItem>
                      ))}
                    </DropdownMenu.RadioGroup>
                  </DropdownMenu.Content>
                </DropdownMenu>
              )}
              {eye}
              <DropdownMenu>
                <DropdownMenu.Trigger render={<Button type="button" variant="ghost" shape="square" size="sm" icon={<DotsThreeVerticalIcon weight="bold" />} aria-label={t('homeedit.options', { name })} />} />
                <DropdownMenu.Content align="end" sideOffset={6}>
                  <DropdownMenu.Item icon={ArrowUpIcon} disabled={i === 0} onClick={() => moveCard(id, -1)}>{t('menuset.up', { name })}</DropdownMenu.Item>
                  <DropdownMenu.Item icon={ArrowDownIcon} disabled={i === cards.length - 1} onClick={() => moveCard(id, 1)}>{t('menuset.down', { name })}</DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu>
            </li>
          )
        }
        return (
          <li key={id} className={`flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2 ${off ? 'opacity-70' : ''}`}>
        <div className="flex min-w-0 basis-full items-center gap-2 sm:flex-1 sm:basis-0">
            <m.icon className={`shrink-0 text-lg ${off ? 'text-kumo-inactive' : 'text-kumo-subtle'}`} />
            <span className="min-w-0 flex-1">
              <span className={`block truncate text-sm ${off ? 'text-kumo-subtle line-through' : 'text-kumo-strong'}`}>{name}</span>
              {id === 'setup' && <span className="block text-xs text-kumo-subtle">{t('homeedit.setupNote')}</span>}
            </span>
        </div>
        <div className="ml-auto flex items-center gap-2">
            {sizes.length > 1 && (
              <PrefGroup label={t('homeedit.sizeOf', { name })}>
                {sizes.map((s) => (
                  <PrefButton key={s} active={size === s} label={`${name}: ${t(SIZE_LABEL[s])}`} onClick={() => setCardSize(id, s)}>{t(SIZE_LABEL[s])}</PrefButton>
                ))}
              </PrefGroup>
            )}
            <Button type="button" variant="ghost" shape="square" size="sm" icon={<ArrowUpIcon />} aria-label={t('menuset.up', { name })} title={t('menuset.up', { name })} disabled={i === 0} onClick={() => moveCard(id, -1)} />
            <Button type="button" variant="ghost" shape="square" size="sm" icon={<ArrowDownIcon />} aria-label={t('menuset.down', { name })} title={t('menuset.down', { name })} disabled={i === cards.length - 1} onClick={() => moveCard(id, 1)} />
            {eye}
        </div>
      </li>
        )
      })}
    </ul>
    </FoldSection>
    </div>
  )
}
