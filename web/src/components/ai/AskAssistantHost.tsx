import { useEffect, type KeyboardEvent } from 'react'
import { Sparkles, X } from 'lucide-react'
import { useInsightsAllowed } from '@/components/layout/insights-access'
import { IconButton } from '@/components/ui/icon-button'
import { useAskAssistantStore } from '@/lib/ask-assistant-store'
import { AgentGlyph, AgentStatus } from './AgentStatus'
import { AskAssistantThread } from './AskAssistantThread'
import { askAssistantStatus } from './ask-assistant-status'
import { useAskAssistantThread } from './use-ask-assistant-thread'
import { pathWithInsightsView } from '@/lib/insights-view'

/** Mounted once in the shell. Owns Ctrl or Command with J and the Ask Assistant container. */
export function AskAssistantHost() {
  const open = useAskAssistantStore((state) => state.open)

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'j') return
      event.preventDefault()
      const state = useAskAssistantStore.getState()
      if (state.open && !state.minimised) state.close()
      else state.openAskAssistant({ pathname: pathWithInsightsView(window.location.pathname) })
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return open ? <AskAssistantPanel /> : null
}

/**
 * Stays mounted while open, minimised or not, so a request in flight keeps
 * running when the sheet folds to its chip.
 */
function AskAssistantPanel() {
  const { context, minimised, minimise, close } = useAskAssistantStore()
  const thread = useAskAssistantThread(context)
  const insightsAllowed = useInsightsAllowed()
  const status = askAssistantStatus({ approvals: thread.approvals.length, pending: thread.pending !== null, notice: thread.notice })

  if (minimised) {
    // Phone only: the chip shows the status in words. On web the panel is simply hidden.
    return (
      <button
        type="button"
        onClick={() => useAskAssistantStore.getState().openAskAssistant(context)}
        aria-label={status ? `Open Ask Assistant, ${status.text}` : 'Open Ask Assistant'}
        className="fixed left-1/2 z-40 flex h-11 -translate-x-1/2 items-center gap-2 rounded-full border border-ws-line-2 bg-ws-paper px-4 text-sm font-semibold text-ws-ink shadow-lg bottom-[calc(var(--undakit-mobile-bottom-bar-height)+env(safe-area-inset-bottom)+12px)] tablet:hidden"
      >
        {status
          ? <AgentGlyph state={status.state} size={16} decorative />
          : <Sparkles className="h-4 w-4 text-ws-accent" aria-hidden="true" />}
        <span>{status?.text ?? 'Ask Assistant'}</span>
      </button>
    )
  }

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Escape') return
    event.stopPropagation()
    minimise()
  }

  return (
    <section
      role="dialog"
      aria-label="Ask Assistant"
      onKeyDown={onKeyDown}
      className="fixed z-40 flex flex-col border-ws-line bg-ws-paper shadow-xl inset-y-0 right-0 w-[420px] border-l max-tablet:inset-0 max-tablet:w-auto max-tablet:border-l-0"
    >
      {/* The phone panel is full screen as the design draws it, with no grab handle; it folds from its close button or Escape. */}
      <header className="flex items-center gap-2 border-b border-ws-line py-2.5 pl-4 pr-3">
        <div className="min-w-0 flex-1">
          <h2 className="m-0 text-[15px] font-bold leading-6 text-ws-ink">Ask Assistant</h2>
          {status
            ? <AgentStatus state={status.state} size={28} text={status.text} className="mt-1" />
            : context.doctype && <p className="m-0 mt-0.5 truncate text-xs text-ws-ink-3">{context.doctype}{context.documentName ? ` ${context.documentName}` : ''}</p>}
        </div>
        {thread.approvals.length > 0 && (
          // An approval exists only where the action needs a person's OK, so the autonomy is Ask first.
          <span className="mt-1 shrink-0 rounded-full bg-ws-surface-2 px-2 py-0.5 text-xs font-semibold text-ws-ink">Ask first</span>
        )}
        {/* TODO(design-data): the header pill should show the owner's autonomy for the action; the Engine has no autonomy setting endpoint. */}
        <IconButton label="Close Ask Assistant" icon={<X />} onClick={close} />
      </header>
      <AskAssistantThread thread={thread} placeholder={composerPlaceholder(context.pathname, insightsAllowed)} />
    </section>
  )
}

/**
 * The composer's hint: Insights asks about numbers; elsewhere Assistant can find, draft or do things. A role without Insights
 * gets no number hint, since its numbers are not offered.
 */
function composerPlaceholder(pathname: string | undefined, insightsAllowed: boolean): string {
  const onInsights = /\/workspace\/insights(\/|$)/.test(pathname ?? '')
  return onInsights && insightsAllowed ? 'Ask about your numbers' : 'Ask Assistant to find, draft or do something'
}
