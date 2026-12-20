// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AnswerCard as AnswerCardData } from '@/lib/api/ai-chat'
import { AnswerCard } from './AnswerCard'
import { ClarifyChoices } from './ClarifyChoices'

const navigate = vi.fn()
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate, Link: () => null }))
const insights = vi.hoisted(() => ({ allowed: true }))
vi.mock('@/components/layout/insights-access', () => ({ useInsightsAllowed: () => insights.allowed }))

afterEach(() => { cleanup(); insights.allowed = true })

const meta = { period: '9 Nov – 15 Nov 2026', compared: '2 Nov – 8 Nov 2026', zone: 'Nairobi time', day_ends: 'days end 04:00', as_of: 'Data as of 19:14' }

function cardOf(overrides: Partial<AnswerCardData>): AnswerCardData {
  return { kind: 'number', label: 'Total sales', verified: true, meta, ...overrides }
}

describe('AnswerCard', () => {
  it.each([
    {
      name: 'a number card prints the Engine value, change and period before exactly as given',
      card: cardOf({ label: 'Total sales · last week', value: 'KES 112,480', change: '▲ 8.4% on the week before', previous: 'KES 103,760' }),
      shows: ['KES 112,480', '▲ 8.4% on the week before', 'Week before: KES 103,760', 'Checked metric', '9 Nov – 15 Nov 2026 vs 2 Nov – 8 Nov 2026 · Nairobi time, days end 04:00 · Data as of 19:14'],
    },
    {
      name: 'an unverified number card says so in its badge',
      card: cardOf({ label: 'Credit given · October (saved by Wanjiru K.)', verified: false, value: 'KES 41,200', change: '—' }),
      shows: ['Not a checked metric', 'KES 41,200'],
    },
    {
      name: 'a table card lists its rows and says how many it cuts',
      card: cardOf({ kind: 'table', label: 'Top products', rows: [{ label: 'Maize flour 2kg', value: 'KES 9,800' }, { label: 'Sugar 1kg', value: 'KES 7,400' }], meta: { ...meta, shown: 2, total: 12 } }),
      shows: ['Maize flour 2kg', 'KES 9,800', 'Sugar 1kg', 'Top 2 of 12 · 9 Nov – 15 Nov 2026 vs 2 Nov – 8 Nov 2026 · Nairobi time, days end 04:00 · Data as of 19:14'],
    },
    {
      name: 'a building card shows the Engine progress',
      card: cardOf({ kind: 'building', label: 'Sales history', change: 'Still building history: 40% done', meta: { ...meta, compared: undefined } }),
      shows: ['Still building history: 40% done'],
    },
  ])('$name', ({ card, shows }) => {
    render(<AnswerCard card={card} />)
    for (const text of shows) expect(screen.getByText(text, { exact: false })).toBeTruthy()
  })

  it.each([
    { name: 'prints the Engine previous_label before the period before', label: 'Month before', change: '▲ 3.1% on the month before', want: 'Month before: KES 96,000' },
    { name: 'falls back to the change line words when previous_label is absent', label: undefined, change: '▲ 8.4% on the week before', want: 'Week before: KES 96,000' },
  ])('a number card $name', ({ label, change, want }) => {
    render(<AnswerCard card={cardOf({ value: 'KES 99,000', change, previous: 'KES 96,000', previous_label: label })} />)
    expect(screen.getByText(want)).toBeTruthy()
    expect(screen.queryByText(/Period before:/)).toBeNull()
  })

  it('a building card has no figure to show', () => {
    const { container } = render(<AnswerCard card={cardOf({ kind: 'building', label: 'Sales history', change: 'Still building history: 40% done' })} />)
    expect(container.querySelector('.tabular-nums')).toBeNull()
  })

  it('a role without Insights sees the figure and no Insights buttons', () => {
    insights.allowed = false
    render(
      <AnswerCard card={cardOf({
        label: 'Total sales', value: 'KES 112,480',
        actions: [
          { kind: 'open_in_insights', label: 'Open in Insights', question: {} },
          { kind: 'see_records', label: 'See the sales', question: { metric: 'sales.total', from: '2026-11-09', to: '2026-11-15' } },
          { kind: 'save_as_report', label: 'Save as report', question: {}, visibility: ['private'] },
        ],
      })} />,
    )
    expect(screen.getByText('KES 112,480')).toBeTruthy()
    expect(screen.queryAllByRole('button')).toEqual([])
  })

  it('shows the actions the Engine left in, Open in Insights first', () => {
    render(
      <AnswerCard card={cardOf({
        label: 'Total sales', value: 'KES 112,480',
        actions: [
          { kind: 'open_in_insights', label: 'Open in Insights', question: {} },
          { kind: 'see_records', label: 'See the sales', question: { metric: 'sales.total', from: '2026-11-09', to: '2026-11-15' } },
          { kind: 'save_as_report', label: 'Save as report', question: {}, visibility: ['private'] },
        ],
      })} />,
    )
    expect(screen.getByRole('button', { name: 'See the sales' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Save as report' })).toBeTruthy()
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['Open in Insights', 'See the sales', 'Save as report'])
  })

  it('opens Explore with the card question when Open in Insights is pressed', () => {
    navigate.mockClear()
    render(
      <AnswerCard card={cardOf({
        label: 'Total sales', value: 'KES 112,480',
        actions: [{ kind: 'open_in_insights', label: 'Open in Insights', question: { record_type: 'sale', measure: 'count', period: 'today' } }],
      })} />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Open in Insights' }))
    const [target] = navigate.mock.calls[0] as [{ to: string; search: Record<string, string> }]
    expect(target.to).toBe('/workspace/insights/explore')
    expect(target.search).toMatchObject({ rt: 'sale', m: 'count', range: 'today' })
  })

  it('names the card as a group by its label', () => {
    render(<AnswerCard card={cardOf({ value: 'KES 1' })} />)
    expect(screen.getByRole('group', { name: 'Total sales' })).toBeTruthy()
  })
})

describe('ClarifyChoices', () => {
  const choice = {
    question: 'Which sales do you mean?',
    choices: [
      { label: 'Total in KES', hint: 'After discounts and refunds. Most people mean this.' },
      { label: 'Number of sales', hint: 'How many receipts' },
    ],
  }

  it('sends the tapped choice label', () => {
    const picked: string[] = []
    render(<ClarifyChoices choice={choice} disabled={false} onPick={(label) => { picked.push(label) }} />)
    expect(screen.getByRole('group', { name: 'Which sales do you mean?' })).toBeTruthy()
    screen.getByRole('button', { name: /Number of sales/ }).click()
    expect(picked).toEqual(['Number of sales'])
  })

  it('does not send while the thread is busy', () => {
    const picked: string[] = []
    render(<ClarifyChoices choice={choice} disabled onPick={(label) => { picked.push(label) }} />)
    for (const button of screen.getAllByRole('button')) expect(button.hasAttribute('disabled')).toBe(true)
    expect(picked).toEqual([])
  })
})
