import { Banner, Button, Dialog, DropdownMenu, Empty, LinkButton, Loader, Text, Tooltip } from '@cloudflare/kumo'
import {
  ArrowUpIcon,
  BrainIcon,
  CaretDownIcon,
  ChatsCircleIcon,
  FilePdfIcon,
  FileTextIcon,
  NotePencilIcon,
  PaperclipIcon,
  SidebarSimpleIcon,
  SlidersHorizontalIcon,
  StopIcon,
  WarningIcon,
  XIcon,
} from '@phosphor-icons/react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type UIEvent } from 'react'
import { DIALOG_FIT, useToast } from '../../components/ui'
import { useI18n, type MessageKey } from '../../i18n'
import { api, billingConfigQuery, type FreeAllowance, type PackagesView, type PublicModel } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { formatNumber } from '../../lib/format'
import { useMediaQuery } from '../../lib/useMediaQuery'
import { useModels } from '../Models'
import {
  ACCEPT,
  FILES_ENABLED,
  AttachmentError,
  deleteAttachmentData,
  loadAttachmentData,
  MAX_ATTACHMENTS,
  needsVision,
  pruneAttachmentData,
  readAttachment,
  saveAttachmentData,
  setAttachmentScope,
} from './attachments'
import { CodeDialog } from './CodeDialog'
import { DecisionsPanel } from './Decisions'
import { HistoryPanel } from './HistoryPanel'
import { loadState, saveState, titleFrom, type PlaygroundState } from './history'
import { formatCost, MessageView } from './Message'
import { ModelPicker } from './ModelPicker'
import { ParamsPanel } from './ParamsPanel'
import { streamChat, type UsageEvent } from './stream'
import { buildRequest, EFFORTS, newConversation, uid, type Attachment, type Conversation, type Effort, type Msg, type Params } from './types'

/** Kept outside components so the purity lint doesn't mistake stream timing for render work. */
const now = () => performance.now()
const SUGGESTIONS: MessageKey[] = ['pg.suggest1', 'pg.suggest2', 'pg.suggest3', 'pg.suggest4']
const EFFORT_LABEL: Record<Effort | 'default', MessageKey> = {
  default: 'pg.effortDefault',
  low: 'pg.effortLow',
  medium: 'pg.effortMedium',
  high: 'pg.effortHigh',
}

/** Keeps a scroll container pinned to the bottom while the user is there; never yanks them back up. */
function useStickToBottom(deps: unknown[]) {
  const ref = useRef<HTMLDivElement>(null)
  const stick = useRef(true)
  useEffect(() => {
    const el = ref.current
    if (el && stick.current) el.scrollTop = el.scrollHeight
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  const onScroll = (e: UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget
    stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
  }
  return { ref, onScroll }
}

function Suggestions({ disabled, onPick }: { disabled: boolean; onPick: (text: string) => void }) {
  const { t } = useI18n()
  return (
    <div className="flex max-w-xl flex-wrap justify-center gap-2">
      {SUGGESTIONS.map((k) => (
        <button
          key={k}
          type="button"
          disabled={disabled}
          onClick={() => onPick(t(k))}
          className="rounded-full border border-kumo-line px-3.5 py-2 text-left text-sm text-kumo-default transition hover:bg-kumo-tint disabled:opacity-50"
        >
          {t(k)}
        </button>
      ))}
    </div>
  )
}

function ChatThread({ conv, running, rate, onRegenerate, onSuggestion }: {
  conv: Conversation
  running: boolean
  rate?: number
  onRegenerate: () => void
  onSuggestion: (text: string) => void
}) {
  const { t } = useI18n()
  const last = conv.messages[conv.messages.length - 1]
  // Re-pin to the bottom when switching chats.
  const { ref, onScroll } = useStickToBottom([conv.id, conv.messages.length, last?.content, last?.reasoning, last?.stats])
  const lastAssistant = [...conv.messages].reverse().find((m) => m.role === 'assistant')
  const canRegenerate = !running && !!conv.model && lastAssistant && !lastAssistant.pending
  return (
    <div ref={ref} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto" aria-live="polite">
      {conv.messages.length === 0 ? (
        <div className="flex h-full flex-col items-center justify-center gap-6 px-4 py-10 text-center">
          <Text variant="heading" size="lg" as="h2">{t('pg.greeting')}</Text>
          <Suggestions disabled={running || !conv.model} onPick={onSuggestion} />
        </div>
      ) : (
        <div className="mx-auto max-w-3xl space-y-8 px-4 py-6">
          {conv.messages.map((m) => (
            <MessageView
              key={m.id}
              msg={m}
              rate={rate}
              onRegenerate={canRegenerate && m.id === lastAssistant?.id ? onRegenerate : undefined}
            />
          ))}
        </div>
      )}
    </div>
  )
}

/** Thinking level for models that support `reasoning_effort`. */
function ThinkingMenu({ value, onChange, disabled }: { value: Effort | null; onChange: (v: Effort | null) => void; disabled: boolean }) {
  const { t } = useI18n()
  return (
    <DropdownMenu>
      <DropdownMenu.Trigger
        render={
          <Button
            size="sm"
            variant="ghost"
            disabled={disabled}
            icon={<BrainIcon />}
            aria-label={t('pg.thinking')}
            className={`rounded-full ${value ? 'text-kumo-brand' : ''}`}
          >
            <span className="hidden sm:inline">{t(EFFORT_LABEL[value ?? 'default'])}</span>
            <CaretDownIcon size={12} className="hidden sm:inline" />
          </Button>
        }
      />
      <DropdownMenu.Content side="top" align="start">
        <DropdownMenu.RadioGroup value={value ?? 'default'} onValueChange={(v: string) => onChange(v === 'default' ? null : (v as Effort))}>
          <DropdownMenu.Label>{t('pg.thinking')}</DropdownMenu.Label>
          {(['default', ...EFFORTS] as const).map((e) => (
            <DropdownMenu.RadioItem key={e} value={e} closeOnClick>
              <span className="flex flex-col">
                <span>{t(EFFORT_LABEL[e])}</span>
                {e === 'default' && <span className="text-xs text-kumo-subtle">{t('pg.effortDefaultHint')}</span>}
              </span>
              <DropdownMenu.RadioItemIndicator />
            </DropdownMenu.RadioItem>
          ))}
        </DropdownMenu.RadioGroup>
      </DropdownMenu.Content>
    </DropdownMenu>
  )
}

interface PendingFile {
  attachment: Attachment
  data: string
}

const formatSize = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`)

/** Files waiting to be sent: image thumbnails and file chips, each removable. */
function PendingFiles({ files, onRemove }: { files: PendingFile[]; onRemove: (id: string) => void }) {
  const { t } = useI18n()
  return (
    <div className="flex flex-wrap gap-2 px-3 pt-3">
      {files.map(({ attachment: a, data }) => (
        <div key={a.id} className="group relative">
          {a.kind === 'image' ? (
            <img src={data} alt={a.name} className="size-14 rounded-lg border border-kumo-hairline object-cover" />
          ) : (
            <div className="flex h-14 max-w-52 items-center gap-2 rounded-lg border border-kumo-hairline bg-kumo-recessed/60 px-2.5">
              {a.kind === 'pdf' ? <FilePdfIcon size={22} className="shrink-0 text-kumo-danger" /> : <FileTextIcon size={22} className="shrink-0 text-kumo-subtle" />}
              <div className="min-w-0 text-xs">
                <div className="truncate font-medium text-kumo-strong">{a.name}</div>
                <div className="text-kumo-subtle">{formatSize(a.size)}</div>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => onRemove(a.id)}
            aria-label={t('pg.removeFile', { name: a.name })}
            className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-kumo-strong text-kumo-base shadow-sm"
          >
            <XIcon size={10} weight="bold" />
          </button>
        </div>
      ))}
    </div>
  )
}

/** Rounded composer: files and message box on top; attach / model / thinking / parameters / send below. */
function Composer({ value, onChange, onKeyDown, onSend, onStop, running, disabled, toolbar, files, canAttach, onFiles, onRemoveFile, warning }: {
  value: string
  onChange: (v: string) => void
  onKeyDown: (e: KeyboardEvent<HTMLTextAreaElement>) => void
  onSend: () => void
  onStop: () => void
  running: boolean
  disabled: boolean
  toolbar: ReactNode
  files: PendingFile[]
  /** Offer attaching (images need a vision model); otherwise the control is hidden. */
  canAttach: boolean
  onFiles: (files: File[]) => void
  onRemoveFile: (id: string) => void
  /** Shown above the toolbar, e.g. when the model can't read the attached images. */
  warning?: string
}) {
  const { t } = useI18n()
  const picker = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const rows = Math.min(8, Math.max(1, value.split('\n').length))
  const canSend = (!!value.trim() || files.length > 0) && !disabled && !warning
  return (
    <div className="mx-auto w-full max-w-3xl">
      <div
        onDragOver={(e) => {
          if (canAttach && e.dataTransfer.types.includes('Files')) {
            e.preventDefault()
            setDragging(true)
          }
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          if (!canAttach) return
          e.preventDefault()
          setDragging(false)
          onFiles([...e.dataTransfer.files])
        }}
        className={`rounded-2xl border bg-kumo-base transition focus-within:border-kumo-brand/60 focus-within:ring-2 focus-within:ring-kumo-brand/15 ${
          dragging ? 'border-kumo-brand ring-2 ring-kumo-brand/20' : 'border-kumo-line'
        }`}
      >
        {files.length > 0 && <PendingFiles files={files} onRemove={onRemoveFile} />}
        <textarea
          onPaste={(e) => {
            const pasted = [...e.clipboardData.files]
            if (canAttach && pasted.length) {
              e.preventDefault()
              onFiles(pasted)
            }
          }}
          aria-label={t('pg.placeholder')}
          rows={rows}
          value={value}
          disabled={disabled}
          placeholder={t('pg.placeholder')}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          className="block max-h-60 w-full resize-none bg-transparent px-4 pt-3.5 pb-1 text-[15px] leading-6 text-kumo-default outline-none placeholder:text-kumo-placeholder disabled:opacity-60 sm:px-5 sm:pt-4"
        />
        {warning && <p className="px-4 pt-1 text-xs text-kumo-danger sm:px-5">{warning}</p>}
        <div className="flex items-center gap-1 px-2 pt-1 pb-2 sm:px-2.5 sm:pb-2.5">
          {canAttach && (
            <>
              <input
                ref={picker}
                type="file"
                multiple
                accept={ACCEPT}
                className="hidden"
                onChange={(e) => {
                  onFiles([...(e.target.files ?? [])])
                  e.target.value = ''
                }}
              />
              <Tooltip
                content={t(FILES_ENABLED ? 'pg.attach' : 'pg.attachImage')}
                render={
                  <Button
                    size="sm"
                    variant="ghost"
                    shape="square"
                    icon={<PaperclipIcon />}
                    aria-label={t(FILES_ENABLED ? 'pg.attach' : 'pg.attachImage')}
                    disabled={disabled || files.length >= MAX_ATTACHMENTS}
                    onClick={() => picker.current?.click()}
                  />
                }
              />
            </>
          )}
          {toolbar}
          <span className="ml-auto hidden pr-2 text-xs text-kumo-subtle md:inline">{t('pg.composerHint')}</span>
          {running ? (
            <Button variant="secondary" shape="circle" icon={<StopIcon weight="fill" />} aria-label={t('pg.stop')} onClick={onStop} className="ml-auto md:ml-0" />
          ) : (
            <Button
              variant="primary"
              shape="circle"
              icon={<ArrowUpIcon weight="bold" />}
              aria-label={t('pg.send')}
              disabled={!canSend}
              onClick={onSend}
              className="ml-auto md:ml-0"
            />
          )}
        </div>
      </div>
    </div>
  )
}

/** The chat to show, with its model falling back to a default when unset or no longer offered. */
function resolveActive(state: PlaygroundState, models: PublicModel[]): Conversation {
  const conv = state.conversations.find((c) => c.id === state.activeId) ?? state.conversations[0]
  if (!models.length || (conv.model && models.some((m) => m.slug === conv.model))) return conv
  // Prefer the model of the most recent chat, so a new chat keeps the last choice.
  const recent = [...state.conversations].sort((a, b) => b.updatedAt - a.updatedAt).find((c) => c.model && models.some((m) => m.slug === c.model))
  return { ...conv, model: recent?.model ?? models[0].slug }
}

/** Keyed by user, so switching accounts never carries one user's chats into another's view. */
export default function Playground() {
  const { me } = useAuth()
  if (!me) return null
  setAttachmentScope(me.id)
  return <PlaygroundView key={me.id} userId={me.id} />
}

function PlaygroundView({ userId }: { userId: string }) {
  const { t } = useI18n()
  const { me } = useAuth()
  const qc = useQueryClient()
  const { data: allModels = [], isLoading } = useModels()
  // Embedding models are API-only; they have nothing to show in a chat.
  const models = useMemo(() => allModels.filter((m) => m.mode !== 'embedding'), [allModels])
  const { data: billing } = useQuery(billingConfigQuery)
  const rate = billing?.idr_per_usd
  // Packages and free tokens pay for a model without credit, so they lift the empty-balance block.
  const { data: packages } = useQuery({ queryKey: ['packages'], queryFn: () => api<PackagesView>('/packages') })
  const { data: freeTokens } = useQuery({ queryKey: ['free-tokens'], queryFn: () => api<FreeAllowance[]>('/me/free-tokens') })
  const isDesktop = useMediaQuery('(min-width: 1024px)')
  const [state, setState] = useState<PlaygroundState>(() => loadState(userId))
  const { params, showParams, showHistory } = state
  const conv = resolveActive(state, models)
  const model = models.find((m) => m.slug === conv.model)
  const isDecision = model?.mode === 'decision'
  const supportsReasoning = !!model?.supports_reasoning
  const supportsVision = !!model?.supports_vision
  const caps = { reasoning: supportsReasoning, vision: supportsVision }
  const toast = useToast()
  const [files, setFiles] = useState<PendingFile[]>([])
  const visionBlocked = !supportsVision && needsVision(files.map((f) => f.attachment))
  const [input, setInput] = useState('')
  const [runningId, setRunningId] = useState<string | null>(null)
  const running = runningId != null
  const controller = useRef<AbortController | null>(null)
  const [mobileHistory, setMobileHistory] = useState(false)

  // Drop stored attachment data that no saved chat refers to any more.
  useEffect(() => {
    const keep = new Set(state.conversations.flatMap((c) => c.messages.flatMap((m) => m.attachments?.map((a) => a.id) ?? [])))
    pruneAttachmentData(keep)
    // Once per visit is enough.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const addFiles = async (picked: File[]) => {
    const room = MAX_ATTACHMENTS - files.length
    if (picked.length > room) toast.error(new Error(t('pg.tooManyFiles', { n: MAX_ATTACHMENTS })))
    for (const file of picked.slice(0, Math.max(0, room))) {
      try {
        const read = await readAttachment(file)
        setFiles((f) => [...f, read])
      } catch (e) {
        toast.error(new Error(e instanceof AttachmentError ? t(FILES_ENABLED ? 'pg.fileRejected' : 'pg.imageRejected', { name: file.name }) : String(e)))
      }
    }
  }

  /** Attachment data for every message in a chat, from IndexedDB. */
  const historyData = (c: Conversation) => loadAttachmentData(c.messages.flatMap((m) => m.attachments?.map((a) => a.id) ?? []))

  // Persist (debounced) so a reload keeps the chat history.
  useEffect(() => {
    const id = setTimeout(() => saveState(state, userId), 400)
    return () => clearTimeout(id)
  }, [state, userId])

  const updateConv = useCallback(
    (id: string, fn: (c: Conversation) => Conversation) =>
      setState((s) => ({ ...s, conversations: s.conversations.map((c) => (c.id === id ? fn(c) : c)) })),
    [],
  )
  const patchLast = useCallback(
    (id: string, patch: Partial<Msg> | ((m: Msg) => Partial<Msg>)) =>
      updateConv(id, (c) => {
        const last = c.messages[c.messages.length - 1]
        return { ...c, messages: [...c.messages.slice(0, -1), { ...last, ...(typeof patch === 'function' ? patch(last) : patch) }] }
      }),
    [updateConv],
  )

  // Stream deltas are batched per animation frame instead of re-rendering per token.
  const buffered = useRef({ convId: '', content: '', reasoning: '' })
  const frame = useRef<number | null>(null)
  const flush = useCallback(() => {
    if (frame.current != null) cancelAnimationFrame(frame.current)
    frame.current = null
    const b = buffered.current
    if (!b.content && !b.reasoning) return
    const { content, reasoning } = b
    b.content = ''
    b.reasoning = ''
    patchLast(b.convId, (m) => ({ content: m.content + content, reasoning: reasoning ? (m.reasoning ?? '') + reasoning : m.reasoning }))
  }, [patchLast])
  const push = (kind: 'content' | 'reasoning', text: string) => {
    buffered.current[kind] += text
    frame.current ??= requestAnimationFrame(flush)
  }

  const streamReply = async (convId: string, body: Record<string, unknown>) => {
    const ctrl = new AbortController()
    controller.current = ctrl
    buffered.current = { convId, content: '', reasoning: '' }
    setRunningId(convId)
    const timing: { started: number; first: number | null; firstAnswer: number | null; usage: UsageEvent | null } = {
      started: now(),
      first: null,
      firstAnswer: null,
      usage: null,
    }

    const finish = (extra: Partial<Msg>) => {
      flush()
      const { started, first, firstAnswer, usage } = timing
      const end = now()
      const genSecs = first == null ? 0 : (end - first) / 1000
      patchLast(convId, (m) => ({
        ...extra,
        pending: false,
        reasoningMs: m.reasoning && first != null ? (firstAnswer ?? end) - first : undefined,
        stats: usage
          ? {
              promptTokens: usage.prompt_tokens,
              completionTokens: usage.completion_tokens,
              cachedTokens: usage.cached_tokens,
              cost: usage.cost ?? null,
              ttftMs: first == null ? null : first - started,
              totalMs: end - started,
              tps: genSecs > 0 && usage.completion_tokens > 0 ? usage.completion_tokens / genSecs : null,
            }
          : undefined,
      }))
      updateConv(convId, (c) => ({ ...c, updatedAt: Date.now() }))
    }

    try {
      await streamChat(body, ctrl.signal, {
        onReasoning: (d) => {
          timing.first ??= now()
          push('reasoning', d)
        },
        onDelta: (d) => {
          timing.first ??= now()
          if (timing.firstAnswer == null) {
            // Thinking just ended; show its duration while the answer streams.
            timing.firstAnswer = now()
            const ms = timing.firstAnswer - timing.first
            flush()
            patchLast(convId, (m) => (m.reasoning ? { reasoningMs: ms } : {}))
          }
          push('content', d)
        },
        // The billing event comes last and carries the cost actually charged.
        onUsage: (u) => {
          timing.usage = { ...timing.usage, ...u }
        },
      })
      finish({})
    } catch (e) {
      finish(ctrl.signal.aborted ? { stopped: true } : { error: e instanceof Error ? e.message : String(e) })
    } finally {
      controller.current = null
      setRunningId(null)
      qc.invalidateQueries({ queryKey: ['me'] })
      qc.invalidateQueries({ queryKey: ['packages'] })
      qc.invalidateQueries({ queryKey: ['free-tokens'] })
    }
  }

  const pendingAssistant = (): Msg => ({ id: uid(), role: 'assistant', content: '', pending: true })

  const send = async (raw: string) => {
    const text = raw.trim()
    const sending = files
    if ((!text && sending.length === 0) || running || !conv.model || visionBlocked) return
    const attachments = sending.map((f) => f.attachment)
    setInput('')
    setFiles([])
    await Promise.all(sending.map((f) => saveAttachmentData(f.attachment.id, f.data)))
    const data = await historyData(conv)
    for (const f of sending) data.set(f.attachment.id, f.data)
    const body = buildRequest(conv, params, caps, data, { content: text, attachments })
    updateConv(conv.id, (c) => ({
      ...c,
      // Persist the (possibly defaulted) model the request was sent with.
      model: conv.model,
      title: c.title || titleFrom(text || attachments[0]?.name || ''),
      updatedAt: Date.now(),
      messages: [...c.messages, { id: uid(), role: 'user', content: text, attachments: attachments.length ? attachments : undefined }, pendingAssistant()],
    }))
    streamReply(conv.id, body)
  }

  const regenerate = async () => {
    if (running) return
    const lastIdx = conv.messages.map((m) => m.role).lastIndexOf('assistant')
    const history = conv.messages.slice(0, lastIdx)
    const body = buildRequest({ ...conv, messages: history }, params, caps, await historyData(conv))
    updateConv(conv.id, (c) => ({ ...c, model: conv.model, messages: [...history, pendingAssistant()] }))
    streamReply(conv.id, body)
  }
  const attachmentIds = (cs: Conversation[]) => cs.flatMap((c) => c.messages.flatMap((m) => m.attachments?.map((a) => a.id) ?? []))

  const stop = () => controller.current?.abort()
  const select = (id: string) => {
    setState((s) => ({ ...s, activeId: id }))
    setMobileHistory(false)
  }
  const newChat = () => {
    setMobileHistory(false)
    // Reuse the open chat when it is still empty.
    if (conv.messages.length === 0) return
    const fresh = newConversation(conv.model)
    setState((s) => ({ ...s, conversations: [fresh, ...s.conversations], activeId: fresh.id }))
  }
  const remove = (id: string) => {
    if (id === runningId) stop()
    deleteAttachmentData(attachmentIds(state.conversations.filter((c) => c.id === id)))
    setState((s) => {
      const rest = s.conversations.filter((c) => c.id !== id)
      if (s.activeId !== id && rest.length) return { ...s, conversations: rest }
      const fresh = newConversation(conv.model)
      return { ...s, conversations: [fresh, ...rest], activeId: fresh.id }
    })
  }
  const clearAll = () => {
    stop()
    deleteAttachmentData(attachmentIds(state.conversations))
    const fresh = newConversation(conv.model)
    setState((s) => ({ ...s, conversations: [fresh], activeId: fresh.id }))
  }
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      send(input)
    } else if (e.key === 'Escape' && running) {
      stop()
    }
  }

  const setParams = (p: Params) => setState((s) => ({ ...s, params: p }))
  const totals = conv.messages.reduce(
    (acc, m) => ({ cost: acc.cost + (m.stats?.cost ?? 0), tokens: acc.tokens + (m.stats ? m.stats.promptTokens + m.stats.completionTokens : 0) }),
    { cost: 0, tokens: 0 },
  )
  const codeBody = buildRequest(
    conv,
    params,
    caps,
    new Map(files.map((f) => [f.attachment.id, f.data])),
    conv.messages.length && !files.length ? undefined : { content: input.trim() || 'Hello!', attachments: files.map((f) => f.attachment) },
  )
  const balance = me?.balance_nano ?? 0
  const noBalance = balance <= 0
  const slug = model?.slug
  const nowMs = Date.now()
  const hasPackage = !!slug && (packages?.owned ?? []).some(
    (p) => p.status === 'active' && p.remaining_tokens > 0 && Date.parse(p.expires_at) > nowMs && p.models.includes(slug),
  )
  // The gateway refuses free tokens while the balance is negative.
  const hasFreeTokens = !!slug && balance >= 0 && (freeTokens ?? []).some(
    (a) => a.topup_needed_nano === 0 && a.tokens_used < a.token_amount && a.model_slugs.includes(slug),
  )
  // Free models cost nothing and packages or free tokens pay for a model, so an
  // empty balance only blocks paid models nothing else covers.
  const blocked = noBalance && !model?.is_free && !hasPackage && !hasFreeTokens

  if (isLoading) return <div className="grid place-items-center py-24"><Loader /></div>
  if (models.length === 0) return <Empty icon={<ChatsCircleIcon size={40} />} title={t('pg.noModels')} />

  const paramsActive = params.system.trim() !== '' || params.temperature != null || params.topP != null || params.maxTokens != null
  const historyPanel = (
    <HistoryPanel
      conversations={state.conversations}
      activeId={conv.id}
      runningId={runningId}
      onSelect={select}
      onDelete={remove}
      onClearAll={clearAll}
    />
  )

  const toolbar = (
    <>
      <ModelPicker
        pill
        models={models}
        value={conv.model}
        disabled={running}
        onChange={(slug) => updateConv(conv.id, (c) => ({ ...c, model: slug }))}
      />
      {supportsReasoning && (
        <ThinkingMenu value={params.reasoningEffort} disabled={running} onChange={(v) => setParams({ ...params, reasoningEffort: v })} />
      )}
      <Tooltip
        content={t(showParams ? 'pg.hideSettings' : 'pg.showSettings')}
        render={
          <Button
            size="sm"
            variant={showParams ? 'secondary' : 'ghost'}
            shape="square"
            icon={<SlidersHorizontalIcon />}
            aria-label={t(showParams ? 'pg.hideSettings' : 'pg.showSettings')}
            aria-pressed={showParams}
            onClick={() => setState((s) => ({ ...s, showParams: !s.showParams }))}
            className={paramsActive && !showParams ? 'text-kumo-brand' : undefined}
          />
        }
      />
    </>
  )

  return (
    // Edge to edge under the app header; history and parameters are side panels split by hairlines.
    // It fills what the layout leaves under the header and above the phone's bottom bar, so the text box and model picker stay in view while the thread scrolls.
    <div className="flex min-h-0 flex-1 bg-kumo-base">
      {isDesktop && showHistory && (
        <aside className="flex w-64 shrink-0 flex-col overflow-hidden border-r border-kumo-hairline bg-kumo-recessed/40">
          <div className="flex h-12 shrink-0 items-center border-b border-kumo-hairline px-4 font-medium">{t('pg.history')}</div>
          <div className="min-h-0 flex-1">{historyPanel}</div>
        </aside>
      )}

      <section className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-12 shrink-0 items-center gap-1.5 border-b border-kumo-hairline px-2 sm:px-3">
          <Tooltip
            content={t('pg.history')}
            render={
              <Button
                size="sm"
                variant="ghost"
                shape="square"
                icon={<SidebarSimpleIcon />}
                aria-label={t('pg.history')}
                aria-pressed={isDesktop ? showHistory : undefined}
                onClick={() => (isDesktop ? setState((s) => ({ ...s, showHistory: !s.showHistory })) : setMobileHistory(true))}
              />
            }
          />
          <div className="min-w-0 flex-1 px-1">
            {conv.title ? <Text bold truncate>{conv.title}</Text> : <Text variant="secondary" truncate>{t('pg.newChat')}</Text>}
          </div>
          {totals.tokens > 0 && isDesktop && (
            <span className="rounded-md bg-kumo-tint px-2 py-0.5 font-mono text-xs text-kumo-subtle">
              {t('pg.sessionTotal', { cost: formatCost(totals.cost), tokens: formatNumber(totals.tokens) })}
            </span>
          )}
          {!isDecision && <CodeDialog body={codeBody} disabled={!conv.model} compact={!isDesktop} />}
          <Button size="sm" variant="secondary" icon={<NotePencilIcon />} onClick={newChat}>{t('pg.newChat')}</Button>
        </header>

        {noBalance && !hasPackage && !hasFreeTokens && (
          <div className="shrink-0 border-b border-kumo-hairline px-3 py-2 sm:px-4 sm:py-3">
            <Banner
              variant="alert"
              icon={<WarningIcon weight="fill" />}
              description={t(blocked ? 'pg.lowBalance' : 'pg.lowBalanceFree')}
              action={<LinkButton href="/billing" size="sm">{t('user.topUp')}</LinkButton>}
            />
          </div>
        )}

        {isDecision && conv.model ? (
          <DecisionsPanel
            model={conv.model}
            toolbar={
              <ModelPicker models={models} value={conv.model} onChange={(slug) => updateConv(conv.id, (c) => ({ ...c, model: slug }))} />
            }
          />
        ) : (
          <>
          <ChatThread conv={conv} running={running} rate={rate} onRegenerate={regenerate} onSuggestion={send} />

          <footer className="shrink-0 border-t border-kumo-hairline bg-kumo-recessed/50 px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-4 sm:py-3">
            <Composer
              value={input}
              onChange={setInput}
              onKeyDown={onKeyDown}
              onSend={() => send(input)}
              onStop={stop}
              running={running}
              disabled={blocked}
              toolbar={toolbar}
              files={files}
              canAttach={FILES_ENABLED || supportsVision}
              onFiles={addFiles}
              onRemoveFile={(id) => setFiles((f) => f.filter((x) => x.attachment.id !== id))}
              warning={visionBlocked ? t('pg.noVision', { model: model?.name ?? conv.model ?? '' }) : undefined}
            />
          </footer>
          </>
        )}
      </section>

      {/* Parameters: side panel on desktop, dialog on mobile; hidden until asked for. */}
      {isDesktop ? (
        showParams && (
          <aside className="flex w-80 shrink-0 flex-col border-l border-kumo-hairline bg-kumo-recessed/40">
            <div className="flex h-12 shrink-0 items-center border-b border-kumo-hairline px-4 font-medium">{t('pg.settings')}</div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4"><ParamsPanel embedded params={params} onChange={setParams} /></div>
          </aside>
        )
      ) : (
        <Dialog.Root open={showParams} onOpenChange={(open) => setState((s) => ({ ...s, showParams: open }))}>
          <Dialog className={DIALOG_FIT} size="lg">
            <div className="flex shrink-0 items-center justify-between border-b border-kumo-hairline px-4 py-3">
              <Dialog.Title className="font-semibold">{t('pg.settings')}</Dialog.Title>
              <Dialog.Close render={(p) => <Button {...p} variant="ghost" shape="square" size="sm" icon={<XIcon />} aria-label={t('common.close')} />} />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              <ParamsPanel embedded params={params} onChange={setParams} />
            </div>
          </Dialog>
        </Dialog.Root>
      )}

      {/* Mobile history: a drawer from the left. */}
      {!isDesktop && (
        <Dialog.Root open={mobileHistory} onOpenChange={setMobileHistory}>
          <Dialog
            size="base"
            className="top-0 left-0 flex h-dvh w-[85vw] max-w-xs translate-x-0 flex-col rounded-none p-0 sm:top-0 data-ending-style:scale-100 data-starting-style:scale-100"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-kumo-hairline px-4 py-3">
              <Dialog.Title className="font-semibold">{t('pg.history')}</Dialog.Title>
              <Dialog.Close render={(p) => <Button {...p} variant="ghost" shape="square" size="sm" icon={<XIcon />} aria-label={t('common.close')} />} />
            </div>
            <div className="min-h-0 flex-1">{historyPanel}</div>
          </Dialog>
        </Dialog.Root>
      )}
    </div>
  )
}
