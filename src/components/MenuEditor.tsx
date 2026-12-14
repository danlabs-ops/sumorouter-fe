import { Button, Dialog } from '@cloudflare/kumo'
import { useState, type ReactElement } from 'react'
import { useI18n } from '../i18n'
import { SidebarMenuEditor, type MenuGroupView } from './MenuSettings'
import { DIALOG_FIT, DialogShell } from './ui'
import { AccountMenuEditor } from './UserMenuSettings'

export type MenuEditorTab = 'sidebar' | 'account'

/**
 * One editor for both menus: the sidebar and the account popup, as two tabs. The button in the sidebar and the rows
 * in Settings open the same dialog, each on the tab it is about.
 */
export function MenuEditorDialog({ groups, trigger, initialTab = 'sidebar' }: {
  groups: MenuGroupView[]
  trigger: (props: object) => ReactElement
  initialTab?: MenuEditorTab
}) {
  const { t } = useI18n()
  const [tab, setTab] = useState<MenuEditorTab>(initialTab)
  const tabClass = (on: boolean) =>
    `rounded-md px-3 py-1.5 text-sm font-medium ${on ? 'bg-kumo-tint text-kumo-strong' : 'text-kumo-subtle hover:text-kumo-default'}`
  return (
    <Dialog.Root onOpenChange={(open) => open && setTab(initialTab)}>
      <Dialog.Trigger render={trigger} />
      <Dialog className={DIALOG_FIT} size="base">
        <DialogShell title={t('menuset.title')} footer={<Dialog.Close render={(p) => <Button {...p} variant="primary">{t('menuset.done')}</Button>} />}>
          <div role="tablist" aria-label={t('menuset.title')} className="mb-4 inline-flex gap-1 rounded-lg border border-kumo-line p-1">
            <button type="button" role="tab" aria-selected={tab === 'sidebar'} className={tabClass(tab === 'sidebar')} onClick={() => setTab('sidebar')}>{t('menued.tabSidebar')}</button>
            <button type="button" role="tab" aria-selected={tab === 'account'} className={tabClass(tab === 'account')} onClick={() => setTab('account')}>{t('menued.tabAccount')}</button>
          </div>
          <div role="tabpanel">{tab === 'sidebar' ? <SidebarMenuEditor groups={groups} /> : <AccountMenuEditor />}</div>
        </DialogShell>
      </Dialog>
    </Dialog.Root>
  )
}
