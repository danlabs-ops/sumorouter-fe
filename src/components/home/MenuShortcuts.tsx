import { Button, DropdownMenu, Input, Text } from '@cloudflare/kumo'
import { CaretUpIcon, DotsThreeIcon, EyeSlashIcon, MagnifyingGlassIcon, PencilSimpleIcon, SidebarSimpleIcon, SquaresFourIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useI18n } from '../../i18n'
import { setShortcutsVisible, useShortcutsVisible } from '../../lib/menuPrefs'
import { pickFavourites, useShortcutFavourites } from '../../lib/shortcutFavourites'
import { useSidebarMenu, useSidebarSettings } from '../Layout'
import { MenuEditorDialog } from '../MenuEditor'
import { Panel, useToast } from '../ui'
import { useShortcutSections, type ShortcutSection } from './shortcutsData'

type Section = ShortcutSection

/** Every menu, by section, with a search box: opens inside the Shortcuts panel, under the tiles. */
function AllMenus({ sections }: { sections: Section[] }) {
  const { t } = useI18n()
  const [q, setQ] = useState('')
  const needle = q.trim().toLowerCase()
  const shown = sections
    .map((g) => ({ ...g, items: g.items.filter((i) => !needle || t(i.label).toLowerCase().includes(needle)) }))
    .filter((g) => g.items.length > 0)
  return (
    <div id="all-menus" className="mt-3 space-y-4 border-t border-kumo-hairline pt-3">
      <div className="relative max-w-sm">
        <MagnifyingGlassIcon className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-kumo-subtle" />
        <Input aria-label={t('home.shortcuts.search')} placeholder={t('home.shortcuts.search')} value={q} onChange={(e) => setQ(e.target.value)} className="w-full pl-9" />
      </div>
      {shown.length === 0 && <Text variant="secondary" size="sm">—</Text>}
      <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((g) => (
          <div key={g.label ?? 'top'} className="min-w-0 space-y-1">
            {g.label && <p className="text-xs font-medium tracking-wide text-kumo-subtle uppercase">{t(g.label)}</p>}
            {g.items.map((i) => (
              <Link key={i.to} to={i.to} className="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm text-kumo-strong hover:bg-kumo-tint">
                <i.icon className="shrink-0 text-lg text-kumo-subtle" />
                <span className="truncate">{t(i.label)}</span>
              </Link>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

/**
 * Shown on Home only while the sidebar is hidden: the favourite menus as icon tiles, and every menu behind the
 * "All menus" tile. 4 to 8 tiles in all, stretched across the full width. The user picks 3 to 7 favourites.
 */
export function MenuShortcuts() {
  const { t } = useI18n()
  const { shortcutsNeeded, showSidebar } = useSidebarMenu()
  const enabled = useShortcutsVisible()
  const saved = useShortcutFavourites()
  const toast = useToast()
  const sections = useShortcutSections()
  const { available } = useSidebarSettings()
  const [editing, setEditing] = useState(false)
  const [allOpen, setAllOpen] = useState(false)
  if (!shortcutsNeeded || !enabled) return null
  const all = sections.flatMap((g) => g.items)
  const favourites = pickFavourites(all, saved)
  // One row of tiles that share the full width; on a narrow screen they wrap and each row still fills it.
  const tile = 'flex min-w-0 grow basis-28 flex-col items-center gap-1.5 rounded-xl border border-kumo-line px-2 py-3 text-center text-xs font-medium text-kumo-strong hover:border-kumo-brand hover:bg-kumo-tint'
  return (
    <>
      <Panel
        title={t('home.shortcuts.title')}
        actions={
          <DropdownMenu>
            <DropdownMenu.Trigger render={<Button variant="ghost" shape="square" size="sm" icon={<DotsThreeIcon weight="bold" />} aria-label={t('home.shortcuts.title')} />} />
            <DropdownMenu.Content align="end" sideOffset={6}>
              <DropdownMenu.Item icon={SidebarSimpleIcon} onClick={showSidebar}>{t('nav.showSidebar')}</DropdownMenu.Item>
              <DropdownMenu.Item icon={PencilSimpleIcon} onClick={() => setEditing(true)}>{t('home.shortcuts.edit')}</DropdownMenu.Item>
              <DropdownMenu.Item
                icon={EyeSlashIcon}
                onClick={() => {
                  setShortcutsVisible(false)
                  toast.success(t('home.shortcuts.hidden'), t('home.shortcuts.hiddenDesc'))
                }}
              >
                {t('home.shortcuts.hide')}
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu>
        }
      >
        <div className="flex flex-wrap gap-2">
          {favourites.map((i) => (
            <Link key={i.to} to={i.to} className={tile}>
              <i.icon className="text-2xl text-kumo-subtle" />
              <span className="max-w-full truncate">{t(i.label)}</span>
            </Link>
          ))}
          <button
            type="button"
            aria-expanded={allOpen}
            aria-controls="all-menus"
            className={`${tile} cursor-pointer ${allOpen ? 'border-kumo-brand bg-kumo-tint' : ''}`}
            onClick={() => setAllOpen((o) => !o)}
          >
            {allOpen ? <CaretUpIcon className="text-2xl text-kumo-subtle" /> : <SquaresFourIcon className="text-2xl text-kumo-subtle" />}
            <span>{t('home.shortcuts.all')}</span>
          </button>
        </div>
        {allOpen && <AllMenus sections={sections} />}
      </Panel>
      <MenuEditorDialog groups={available} initialTab="shortcuts" open={editing} onOpenChange={setEditing} />
    </>
  )
}
