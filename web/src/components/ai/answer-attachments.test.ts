import { describe, expect, it } from 'vitest'
import type { AIChatMessage, AnswerAttachment } from '@/lib/api/ai-chat'
import { placeAttachments } from './answer-attachments'

const cards = { cards: [{ kind: 'number', label: 'Total sales', verified: true, value: 'KES 112,480', meta: { period: 'Today', zone: 'Nairobi time', day_ends: 'days end 04:00', as_of: 'Data as of 19:14' } }] }
const choice = { question: 'Which sales?', choices: [{ label: 'Paid', hint: 'Money in' }, { label: 'Booked', hint: 'Orders' }] }

const transcript: AIChatMessage[] = [
  { role: 'user', content: 'How did sales do?', run_id: 'run-1' },
  { role: 'assistant', content: 'Working on it.', run_id: 'run-1' },
  { role: 'assistant', content: 'Sales today were KES 112,480.', run_id: 'run-1' },
  { role: 'user', content: 'And stock?', run_id: 'run-2' },
  { role: 'assistant', content: 'Which stock?', run_id: 'run-2' },
]

describe('placeAttachments', () => {
  it.each([
    {
      name: 'puts a card set under the last reply of its run',
      attachments: [{ run_id: 'run-1', kind: 'card', content: cards }] as AnswerAttachment[],
      want: { 2: { cards: cards.cards } },
    },
    {
      name: 'puts a clarifying question under the reply of its run',
      attachments: [{ run_id: 'run-2', kind: 'choices', content: choice }] as AnswerAttachment[],
      want: { 4: { choices: choice } },
    },
    {
      name: 'leaves a message with no matching run alone',
      attachments: [{ run_id: 'run-9', kind: 'card', content: cards }] as AnswerAttachment[],
      want: {},
    },
    {
      name: 'ignores an empty run id and a card set with no cards',
      attachments: [{ run_id: '', kind: 'card', content: cards }, { run_id: 'run-1', kind: 'card', content: { cards: [] } }] as AnswerAttachment[],
      want: {},
    },
    {
      name: 'ignores a choice question with no question text',
      attachments: [{ run_id: 'run-2', kind: 'choices', content: { choices: [] } }] as AnswerAttachment[],
      want: {},
    },
  ])('$name', ({ attachments, want }) => {
    const placed = placeAttachments(transcript, attachments)
    const withAnswers = placed.flatMap((message, index) => (message.cards || message.choices ? [index] : []))
    expect(withAnswers).toEqual(Object.keys(want).map(Number))
    for (const [index, fields] of Object.entries(want)) {
      expect(placed[Number(index)]).toMatchObject(fields)
    }
  })

  it('keeps a reply that already carries its cards, and never changes the input', () => {
    const live: AIChatMessage[] = [{ role: 'assistant', content: 'Done.', run_id: 'run-1', cards: [] }]
    const placed = placeAttachments(live, [{ run_id: 'run-1', kind: 'card', content: cards }])
    expect(placed[0].cards).toEqual([])
    expect(live[0].cards).toEqual([])
  })
})
