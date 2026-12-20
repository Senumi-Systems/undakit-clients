import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { UndakitApiError } from '@/lib/api/client'
import { cancelAIRun, fetchAIChatConversation, newRunId, sendAIChatMessage, type AIChatContext, type AIChatConversation } from '@/lib/api/ai-chat'
import { fetchAiApprovals, grantAiApproval, type AiApproval } from '@/lib/api/approvals'
import type { AskAssistantContext } from '@/lib/ask-assistant-store'
import { placeAttachments } from './answer-attachments'

/** Query key of one page or record's transcript. Empty parts keep the key stable. */
export function askAssistantThreadKey(context: AskAssistantContext) {
  return ['ai-chat', context.pathname ?? '', context.doctype ?? '', context.documentName ?? ''] as const
}

function toChatContext(context: AskAssistantContext): AIChatContext {
  return { pathname: context.pathname, doctype: context.doctype, documentName: context.documentName }
}

/** What happened to the last turn. Tied to its thread, so leaving the page drops it. */
export type AskAssistantNotice =
  | { kind: 'failed'; message: string; code: string | null }
  /** `cancelled`: the Engine confirmed the run was cancelled, not only that this device stopped waiting. */
  | { kind: 'stopped'; cancelled?: boolean }
  | { kind: 'done'; action: string }

interface ThreadState {
  thread: string
  pending: string | null
  notice: AskAssistantNotice | null
}

/**
 * The transcript for one context, restored from the Engine and extended by
 * each turn. The React Query cache is the only copy of the transcript.
 */
export type AskAssistantThreadState = ReturnType<typeof useAskAssistantThread>

export function useAskAssistantThread(context: AskAssistantContext) {
  const queryClient = useQueryClient()
  const thread = askAssistantThreadKey(context).join('|')
  const conversation = useQuery({
    queryKey: askAssistantThreadKey(context),
    queryFn: () => fetchAIChatConversation(toChatContext(context)),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  })
  const approvals = useQuery({
    queryKey: ['ai-approvals', 'pending_approval'],
    queryFn: () => fetchAiApprovals('pending_approval'),
    refetchInterval: 30_000,
  })

  const [turn, setTurn] = useState<ThreadState>({ thread, pending: null, notice: null })
  // The turn in flight: its controller (stops this device's wait) and its run id (names the run for cancel).
  const turnRef = useRef<{ controller: AbortController; runId: string } | null>(null)

  // Leaving the context stops this device's wait only. The run keeps going on the Engine.
  useEffect(() => () => turnRef.current?.controller.abort(), [thread])

  const ask = useCallback(async (text: string) => {
    const controller = new AbortController()
    const runId = newRunId()
    turnRef.current = { controller, runId }
    const key = askAssistantThreadKey(context)
    setTurn({ thread, pending: text, notice: null })
    try {
      // A transcript read still in flight must land before this turn is appended, or it would overwrite the reply.
      await queryClient.ensureQueryData({ queryKey: key, queryFn: () => fetchAIChatConversation(toChatContext(context)) }).catch(() => undefined)
      const reply = await sendAIChatMessage(text, toChatContext(context), { runId, signal: controller.signal })
      if (reply.status === 'cancelled') {
        // Stopped from another tab or device: no answer to show.
        setTurn((state) => ({ ...state, notice: { kind: 'stopped', cancelled: true } }))
        return
      }
      queryClient.setQueryData<AIChatConversation>(key, (previous) => ({
        ...previous,
        messages: [
          ...(previous?.messages ?? []),
          { role: 'user', content: text },
          { role: 'assistant', content: reply.reply || 'Done.', run_id: reply.run_id, cards: reply.cards, choices: reply.choices },
        ],
        last_run_id: reply.run_id ?? previous?.last_run_id,
      }))
      setTurn((state) => ({ ...state, notice: reply.action ? { kind: 'done', action: reply.action } : null }))
    } catch (reason) {
      const notice: AskAssistantNotice = controller.signal.aborted
        ? { kind: 'stopped' }
        : { kind: 'failed', message: (reason as Error).message, code: reason instanceof UndakitApiError ? reason.code : null }
      setTurn((state) => ({ ...state, notice }))
    } finally {
      if (turnRef.current?.controller === controller) turnRef.current = null
      setTurn((state) => ({ ...state, pending: null }))
      void queryClient.invalidateQueries({ queryKey: ['ai-runs'] })
    }
  }, [context, queryClient, thread])

  /**
   * Stops this turn: stops this device's wait and cancels the run on the Engine.
   * Best effort: an Engine without cancel, or a run that already finished, is not an error here.
   */
  const stop = useCallback(() => {
    const turn = turnRef.current
    if (!turn) return
    turnRef.current = null
    turn.controller.abort()
    cancelAIRun(turn.runId)
      .then(() => setTurn((state) => ({ ...state, notice: { kind: 'stopped', cancelled: true } })))
      .catch(() => undefined)
      .finally(() => void queryClient.invalidateQueries({ queryKey: ['ai-runs'] }))
  }, [queryClient])

  const [granting, setGranting] = useState<string | null>(null)
  const [grantError, setGrantError] = useState<string | null>(null)
  const approve = useCallback(async (approval: AiApproval) => {
    setGranting(approval.id)
    setGrantError(null)
    try {
      await grantAiApproval(approval.id)
      await queryClient.invalidateQueries({ queryKey: ['ai-approvals'] })
    } catch (reason) {
      setGrantError((reason as Error).message)
    } finally {
      setGranting(null)
    }
  }, [queryClient])

  const sameThread = turn.thread === thread
  const transcript = conversation.data
  const messages = useMemo(() => placeAttachments(transcript?.messages ?? [], transcript?.attachments), [transcript])
  return {
    messages,
    loading: conversation.isPending,
    loadError: conversation.isError ? (conversation.error as Error).message : null,
    pending: sameThread ? turn.pending : null,
    notice: sameThread ? turn.notice : null,
    approvals: approvals.data ?? [],
    ask,
    stop,
    approve,
    granting,
    grantError,
  }
}
