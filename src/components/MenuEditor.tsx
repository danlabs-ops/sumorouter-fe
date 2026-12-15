import { Button, Dialog } from '@cloudflare/kumo'
import { useState, type ReactElement } from 'react'
import { useI18n, type MessageKey } from '../i18n'
import { useMediaQuery } from '../lib/useMediaQuery'
import { HomeLayoutEditor } from './home/HomeLayoutEditor'
import { ShortcutFavouritesEditor } from './home/ShortcutFavouritesEditor'
import { SidebarMenuEditor, type MenuGroupView } from './MenuSettings'
import { DIALOG_FIT, DialogShell } from './ui'
import { AccountMenuEditor } from './UserMenuSettings'

export type MenuEditorTab = 'sidebar' | 'account' | 'home' | 'shortcuts'

const TABS: { id: MenuEditorTab; tab: MessageKey; title: MessageKey }[] = [
  { id: 'sidebar', tab: 'menued.tabSidebar', title: 'menued.titleSidebar' },
  { id: 'account', tab: 'menued.tabAccount', title: 'usermenuset.title' },
  { id: 'home', tab: 'menued.tabHome', title: 'homeedit.title' },
  { id: 'shortcuts', tab: 'home.shortcuts.title', title: 'menued.titleShortcuts' },
]

/** The tabs and the editor under them. It lives inside the dialog, so each opening starts on the tab it was asked for. */
function MenuEditorBody({ groups, initialTab }: { groups: MenuGroupView[]; initialTab: MenuEditorTab }) {
  const { t } = useI18n()
  // The Shortcuts panel never shows on a phone (the sidebar is a sheet there), so it has no tab either.
  const phone = useMediaQuery('(max-width: 767px)')
  const tabs = phone ? TABS.filter((x) => x.id !== 'shortcuts') : TABS
  const [tab, setTab] = useState<MenuEditorTab>(initialTab)
  const current = tabs.find((x) => x.id === tab) ?? tabs[0]
  const tabClass = (on: boolean) =>
    `rounded-md px-3 py-1.5 text-sm font-medium ${on ? 'bg-kumo-tint text-kumo-strong' : 'text-kumo-subtle hover:text-kumo-default'}`
  return (
    <DialogShell title={t(current.title)} footer={<Dialog.Close render={(p) => <Button {...p} variant="primary">{t('menuset.done')}</Button>} />}>
      <div role="tablist" aria-label={t(current.title)} className="mb-4 inline-flex gap-1 rounded-lg border border-kumo-line p-1">
        {tabs.map((x) => (
          <button key={x.id} type="button" role="tab" aria-selected={current.id === x.id} className={tabClass(current.id === x.id)} onClick={() => setTab(x.id)}>{t(x.tab)}</button>
        ))}
      </div>
      <div role="tabpanel">
        {current.id === 'sidebar' ? <SidebarMenuEditor groups={groups} /> : current.id === 'account' ? <AccountMenuEditor /> : current.id === 'home' ? <HomeLayoutEditor /> : <ShortcutFavouritesEditor />}
      </div>
    </DialogShell>
  )
}

/**
 * One editor for the menus and Home: the sidebar, the account popup, the Home page and its Shortcuts, as four tabs. The button in the
 * sidebar, the rows in Settings and the buttons on Home open the same dialog, each on the tab it is about, and the
 * title follows the tab. Open it from a button (`trigger`) or control it from outside (`open`).
 */
export function MenuEditorDialog({ groups, trigger, initialTab = 'sidebar', open, onOpenChange }: {
  groups: MenuGroupView[]
  trigger?: (props: object) => ReactElement
  initialTab?: MenuEditorTab
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <Dialog.Trigger render={trigger} />}
      <Dialog className={DIALOG_FIT} size="lg">
        <MenuEditorBody groups={groups} initialTab={initialTab} />
      </Dialog>
    </Dialog.Root>
  )
}
