import { Button } from '@cloudflare/kumo'
import { useI18n } from '../i18n'

/**
 * Messages at the top of an editor's scrolling area, kept in view as you scroll: a warning that appears only when you
 * touch the last required entry, and an "undo" bar after a preset or a reset.
 */
export function EditorNotices({ notice, onUndo }: { notice?: string | null; onUndo?: (() => void) | null }) {
  const { t } = useI18n()
  if (!notice && !onUndo) return null
  return (
    <div className="sticky top-0 z-10 -mx-1 mb-3 space-y-2 bg-kumo-base px-1 pb-1" role="status" aria-live="polite">
      {notice && <p className="rounded-lg border border-kumo-warning/50 bg-kumo-warning/10 px-3 py-2 text-sm text-kumo-strong">{notice}</p>}
      {onUndo && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-kumo-line px-3 py-1.5 text-sm text-kumo-default">
          <span>{t('menued.changed')}</span>
          <Button type="button" size="sm" variant="secondary" onClick={onUndo}>{t('menued.undo')}</Button>
        </div>
      )}
    </div>
  )
}
