import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Link } from '@tanstack/react-router'
import { Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CardDescription } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Cluster, Inline, Stack } from '@/components/ui/stack'
import { useOnline } from '@/lib/online'
import type { AiApproval } from '@/lib/api/approvals'
import type { AIChatMessage } from '@/lib/api/ai-chat'
import { AnswerCard } from './AnswerCard'
import { ClarifyChoices } from './ClarifyChoices'
import type { AskAssistantNotice, AskAssistantThreadState } from './use-ask-assistant-thread'

const replyComponents = {
  p: ({ children }: { children?: ReactNode }) => <p className="m-0 mb-2 text-[15px] leading-normal tablet:text-sm last:mb-0">{children}</p>,
  ul: ({ children }: { children?: ReactNode }) => <ul className="my-2 list-disc space-y-1 pl-5">{children}</ul>,
  ol: ({ children }: { children?: ReactNode }) => <ol className="my-2 list-decimal space-y-1 pl-5">{children}</ol>,
  strong: ({ children }: { children?: ReactNode }) => <strong className="font-semibold">{children}</strong>,
}

function formatExpiry(value?: string) {
  if (!value) return null
  const date = new Date(value)
  // The Engine sends the zero time for "no expiry".
  if (Number.isNaN(date.getTime()) || date.getUTCFullYear() < 2000) return null
  return date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

function ApprovalRequest({ approval, granting, onApprove }: { approval: AiApproval; granting: boolean; onApprove: () => void }) {
  const expires = formatExpiry(approval.expires_at)
  return (
    <section aria-label="Waiting for your approval" className="rounded-xl border border-ws-line-2 bg-ws-surface p-3">
      {/* TODO(design-data): the approval carries no plan: who, how many and the exact text. Engine needs to return a plan preview and a scope. */}
      <p className="m-0 mt-2 font-mono text-xs text-ws-ink-3">{approval.tool_name}</p>
      <p className="m-0 mt-1 text-xs text-ws-ink-3">Nothing changes until you approve.{expires && ` Expires ${expires}.`}</p>
      <div className="mt-3 flex gap-2">
        <Button type="button" busy={granting} onClick={onApprove}>Approve</Button>
        {/* TODO(design-data): Cancel needs an approval reject endpoint; the Engine has only grant. */}
      </div>
    </section>
  )
}

/** The request bubble: ink on paper, square at the tail corner, as the design draws it. */
const USER_BUBBLE = 'm-0 ml-auto max-w-[92%] rounded-2xl rounded-br-sm bg-ws-ink px-3.5 py-2.5 text-[15px] leading-normal text-ws-paper tablet:text-sm'

/** An assistant reply: Assistant's sentence, its scope chip, its answer cards, or its clarifying choices. */
function AssistantReply({ message, disabled, onPick }: Readonly<{ message: AIChatMessage; disabled: boolean; onPick: (label: string) => void }>) {
  const scope = message.cards?.find((card) => card.scope_note)?.scope_note
  return (
    <Stack className="gap-2.5 text-ws-ink">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={replyComponents}>{message.content}</ReactMarkdown>
      {scope && <Cluster className="h-6.5 w-fit rounded-full bg-ws-info-tint px-2.5 text-xs font-semibold text-ws-info-ink">{scope}</Cluster>}
      {message.cards && message.cards.length > 0 && (
        <Stack className="gap-2">
          {message.cards.map((card) => <AnswerCard key={`${card.kind}-${card.label}-${card.meta.period}`} card={card} />)}
        </Stack>
      )}
      {message.choices && <ClarifyChoices choice={message.choices} disabled={disabled} onPick={onPick} />}
    </Stack>
  )
}

function Notice({ notice }: { notice: AskAssistantNotice }) {
  if (notice.kind === 'done') return <p role="status" className="m-0 text-sm text-ws-ink">{notice.action}</p>
  if (notice.kind === 'stopped') {
    return <p role="status" className="m-0 text-sm text-ws-ink-3">{notice.cancelled ? 'Stopped.' : 'Stopped. This request may still finish on the server.'}</p>
  }
  return (
    <div role="alert" className="rounded-lg border border-ws-line-2 bg-ws-surface p-3 text-sm text-ws-red">
      {notice.message}
      {notice.code === 'ai.provider_not_configured' && (
        <>
          {' '}
          <Link to="/workspace/admin/secrets" className="font-semibold underline underline-offset-2">Configure a provider</Link>
        </>
      )}
    </div>
  )
}

/** Approvals, the transcript, the last outcome and the composer for one context. */
export function AskAssistantThread({ thread, placeholder = 'Ask Assistant to find, draft or do something' }: { thread: AskAssistantThreadState; placeholder?: string }) {
  const online = useOnline()
  const [draft, setDraft] = useState('')
  const busy = thread.pending !== null
  const logRef = useRef<HTMLDivElement>(null)

  // The newest message stays in view above the composer: the log scrolls to its end whenever the thread grows.
  useEffect(() => {
    const log = logRef.current
    if (log) log.scrollTop = log.scrollHeight
  }, [thread.messages, thread.pending, thread.notice])

  const send = async () => {
    const text = draft.trim()
    if (!text || busy || !online) return
    setDraft('')
    await thread.ask(text)
  }

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    void send()
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={logRef} className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-4 py-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {thread.approvals.map((approval) => (
          <ApprovalRequest
            key={approval.id}
            approval={approval}
            granting={thread.granting === approval.id}
            onApprove={() => void thread.approve(approval)}
          />
        ))}
        {thread.grantError && <p role="alert" className="m-0 text-sm text-ws-red">{thread.grantError}</p>}
        {thread.loadError && <p role="alert" className="m-0 text-sm text-ws-red">{thread.loadError}</p>}
        {thread.loading && <p className="m-0 text-sm text-ws-ink-3">Loading this conversation…</p>}
        {thread.messages.map((message, index) => (
          message.role === 'user'
            ? <p key={index} className={USER_BUBBLE}>{message.content}</p>
            : <AssistantReply key={index} message={message} disabled={busy || !online} onPick={(label) => { void thread.ask(label) }} />
        ))}
        {/* TODO(design-data): steps, sources and progress need the Engine to report run steps and the records used. Reply text is all the chat API returns. */}
        {thread.pending && <p className={USER_BUBBLE}>{thread.pending}</p>}
        {thread.pending && (
          <Cluster role="status" className="items-center gap-2">
            <Inline aria-hidden="true" className="size-2 animate-pulse rounded-full bg-ws-accent motion-reduce:animate-none" />
            <CardDescription className="text-[13px] text-ws-ink-3">Running the numbers…</CardDescription>
          </Cluster>
        )}
        {thread.notice && <Notice notice={thread.notice} />}
      </div>

      <form onSubmit={onSubmit} className="border-t border-ws-line p-3">
        <div className="flex items-center gap-2">
          <Input
            aria-label="Ask Assistant"
            placeholder={placeholder}
            value={draft}
            disabled={!online}
            onChange={(event) => setDraft(event.target.value)}
            className="min-w-0 flex-1"
          />
          {busy
            ? <Button type="button" variant="secondary" onClick={() => thread.stop()}>Stop</Button>
            : <Button type="submit" size="icon-lg" aria-label="Send" icon={<Send aria-hidden="true" />} disabled={!online} />}
        </div>
        {!online && <p role="status" className="m-0 mt-2 text-xs text-ws-ink-3">You&apos;re offline. Assistant can&apos;t send requests until you&apos;re back online.</p>}
      </form>
    </div>
  )
}
