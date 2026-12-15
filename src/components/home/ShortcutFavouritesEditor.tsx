import { Button } from '@cloudflare/kumo'
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, XIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { useI18n, type MessageKey } from '../../i18n'
import {
  MAX_FAVOURITES,
  MIN_FAVOURITES,
  getShortcutFavourites,
  pickFavourites,
  resetShortcutFavourites,
  setShortcutFavourites,
  useShortcutFavourites,
} from '../../lib/shortcutFavourites'
import { EditorNotices } from '../EditorNotices'
import { FoldSection } from '../FoldSection'
import { PresetBar } from '../PresetBar'
import { useShortcutSections } from './shortcutsData'

type PresetId = 'default' | 'compact' | 'developer'
/** Ready-made lists, by page. A page this account can't reach is skipped, and the list is topped up to the minimum. */
const PRESET_PATHS: Record<PresetId, string[] | null> = {
  default: null, // the sidebar's first menus
  compact: ['/playground', '/keys', '/usage', '/billing'],
  developer: ['/playground', '/keys', '/models', '/docs', '/usage', '/quickstart', '/integrations'],
}
const PRESETS: { id: PresetId; label: MessageKey; desc: MessageKey }[] = [
  { id: 'default', label: 'menued.presetDefault', desc: 'home.shortcuts.presetDefaultDesc' },
  { id: 'compact', label: 'menued.presetCompact', desc: 'home.shortcuts.presetCompactDesc' },
  { id: 'developer', label: 'menued.presetDeveloper', desc: 'home.shortcuts.presetDeveloperDesc' },
]

/**
 * The fourth tab of the menu editor: which menus are tiles in Home's Shortcuts panel, and in what order.
 * 3 to 7 favourites; the "All menus" tile makes the row 4 to 8. Stored in this browser.
 */
export function ShortcutFavouritesEditor() {
  const { t } = useI18n()
  const sections = useShortcutSections()
  const saved = useShortcutFavourites()
  const [undo, setUndo] = useState<(() => void) | null>(null)
  const all = sections.flatMap((g) => g.items)
  const list = pickFavourites(all, saved)
  const paths = list.map((e) => e.to)
  const rest = all.filter((e) => !paths.includes(e.to))
  const atMin = list.length <= Math.min(MIN_FAVOURITES, all.length)
  const atMax = list.length >= MAX_FAVOURITES

  const presetPaths = (id: PresetId) => pickFavourites(all, PRESET_PATHS[id]).map((e) => e.to)
  const activePreset = PRESETS.find((p) => presetPaths(p.id).join('|') === paths.join('|'))
  const remember = () => {
    const before = getShortcutFavourites()
    setUndo(() => () => (before === null ? resetShortcutFavourites() : setShortcutFavourites(before)))
  }
  const applyPreset = (id: PresetId) => {
    if (activePreset?.id === id) return
    remember()
    if (id === 'default') resetShortcutFavourites()
    else setShortcutFavourites(presetPaths(id))
  }
  const move = (i: number, dir: -1 | 1) => {
    const next = [...paths]
    ;[next[i], next[i + dir]] = [next[i + dir], next[i]]
    setShortcutFavourites(next)
  }
  const reset = () => {
    remember()
    resetShortcutFavourites()
  }

  return (
    <div>
      <EditorNotices onUndo={undo ? () => { undo(); setUndo(null) } : null} />
      <p className="mb-4 text-sm text-kumo-subtle">{t('home.shortcuts.favDesc')}</p>

      <PresetBar presets={PRESETS} active={activePreset?.id} onApply={applyPreset} onReset={reset} />

      <FoldSection className="mb-3" defaultOpen title={t('home.shortcuts.favList')} count={`${list.length}/${MAX_FAVOURITES}`}>
      <ul className="divide-y divide-kumo-hairline">
        {list.map((e, i) => {
          const name = t(e.label)
          return (
            <li key={e.to} className="flex items-center gap-2 px-3 py-1.5">
              <e.icon className="shrink-0 text-lg text-kumo-subtle" />
              <span className="min-w-0 flex-1 truncate text-sm text-kumo-strong">{name}</span>
              <Button type="button" variant="ghost" shape="square" size="sm" icon={<ArrowUpIcon />} aria-label={t('menuset.up', { name })} title={t('menuset.up', { name })} disabled={i === 0} onClick={() => move(i, -1)} />
              <Button type="button" variant="ghost" shape="square" size="sm" icon={<ArrowDownIcon />} aria-label={t('menuset.down', { name })} title={t('menuset.down', { name })} disabled={i === list.length - 1} onClick={() => move(i, 1)} />
              <Button
                type="button"
                variant="ghost"
                shape="square"
                size="sm"
                icon={<XIcon />}
                aria-label={t('home.shortcuts.favRemove', { name })}
                title={atMin ? t('home.shortcuts.favMin', { n: MIN_FAVOURITES }) : t('home.shortcuts.favRemove', { name })}
                disabled={atMin}
                onClick={() => setShortcutFavourites(paths.filter((p) => p !== e.to))}
              />
            </li>
          )
        })}
      </ul>

      </FoldSection>

      {rest.length > 0 && (
        <FoldSection title={t('home.shortcuts.favAdd')} count={`${rest.length}`}>
          <ul className="divide-y divide-kumo-hairline">
            {rest.map((e) => {
              const name = t(e.label)
              return (
                <li key={e.to} className="flex items-center gap-2 px-3 py-1.5">
                  <e.icon className="shrink-0 text-lg text-kumo-subtle" />
                  <span className="min-w-0 flex-1 truncate text-sm text-kumo-strong">{name}</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    icon={<PlusIcon />}
                    aria-label={t('home.shortcuts.favAddOne', { name })}
                    title={atMax ? t('home.shortcuts.favMax', { n: MAX_FAVOURITES }) : undefined}
                    disabled={atMax}
                    onClick={() => setShortcutFavourites([...paths, e.to])}
                  >
                    {t('usermenuset.addEntry')}
                  </Button>
                </li>
              )
            })}
          </ul>
        </FoldSection>
      )}

    </div>
  )
}
