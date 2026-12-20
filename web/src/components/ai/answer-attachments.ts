// Rules for restoring an Ask Assistant transcript: which stored cards and clarifying questions belong under which reply.
// Kept out of the hook and component files so they export only what they need.
import type { AIChatMessage, AnswerAttachment, AnswerCard, ChoiceQuestion } from '@/lib/api/ai-chat'

/**
 * Places each stored attachment under the reply that wrote it: the last assistant message of the same run, so the
 * reply sentence comes first and its cards after it. A reply that already carries its cards or choices keeps them.
 */
export function placeAttachments(messages: readonly AIChatMessage[], attachments: readonly AnswerAttachment[] | undefined): AIChatMessage[] {
  const out = messages.map((message) => ({ ...message }))
  for (const attachment of attachments ?? []) {
    const reply = lastReplyOfRun(out, attachment.run_id)
    if (!reply) continue
    if (attachment.kind === 'card') {
      const cards = cardsOf(attachment.content)
      if (cards.length > 0 && !reply.cards) reply.cards = cards
    } else if (attachment.kind === 'choices') {
      const choices = choiceOf(attachment.content)
      if (choices && !reply.choices) reply.choices = choices
    }
  }
  return out
}

/** The last assistant message written by a run, or undefined. An empty run id matches nothing. */
function lastReplyOfRun(messages: AIChatMessage[], runID: string): AIChatMessage | undefined {
  if (runID === '') return undefined
  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index]
    if (message.role === 'assistant' && message.run_id === runID) return message
  }
  return undefined
}

/** The cards of a stored card record, which keeps its cards under "cards". Anything else reads as no cards. */
function cardsOf(content: unknown): AnswerCard[] {
  if (!isRecord(content) || !Array.isArray(content.cards)) return []
  return content.cards.filter(isRecord) as unknown as AnswerCard[]
}

/** A stored clarifying question: its text and its choices. */
function choiceOf(content: unknown): ChoiceQuestion | undefined {
  if (!isRecord(content) || typeof content.question !== 'string' || !Array.isArray(content.choices)) return undefined
  return content as unknown as ChoiceQuestion
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
