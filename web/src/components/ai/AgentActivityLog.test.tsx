// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { AgentActivityLog, type AgentActivityEntry } from './AgentActivityLog'

afterEach(cleanup)

const base: AgentActivityEntry = { id: '1', time: '11:42', state: 'done', what: 'Sent 11 reminders, 3 by SMS' }

function rows(count: number): AgentActivityEntry[] {
  return Array.from({ length: count }, (_, index) => ({ ...base, id: String(index), what: `Run ${index}` }))
}

describe('AgentActivityLog', () => {
  it('shows a quiet placeholder while loading, not the unavailable line', () => {
    render(<AgentActivityLog entries={undefined} />)
    expect(screen.queryByText('Activity is not available yet.')).toBeNull()
    expect(screen.queryByText('Nothing has run yet.')).toBeNull()
  })

  it('says the person\'s own requests are listed, and shows a load error in plain words', () => {
    render(<AgentActivityLog entries={undefined} error="Engine timeout" />)
    expect(screen.getByText('Your requests to the assistant, newest first.')).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toBe('Engine timeout')
  })

  it.each([
    { name: 'unavailable', entries: null, text: 'Activity is not available yet.' },
    { name: 'empty', entries: [], text: 'Nothing has run yet.' },
  ])('says so in one plain line when $name', ({ entries, text }) => {
    render(<AgentActivityLog entries={entries} />)
    const line = screen.getByText(text)
    expect(line.tagName).toBe('P')
    expect(line.className).not.toContain('border')
    expect(screen.queryByRole('list')).toBeNull()
  })

  it.each([
    { name: 'approved', approvedBy: 'Amina W.', text: 'Done · approved by Amina W.' },
    { name: 'not approved', approvedBy: undefined, text: 'Done' },
  ])('sub-line names the state in words, $name', ({ approvedBy, text }) => {
    render(<AgentActivityLog entries={[{ ...base, approvedBy }]} />)
    const row = screen.getByText(base.what).closest('li') as HTMLElement
    expect(within(row).getByText(text)).toBeTruthy()
  })

  it('names the error state in words and offers no Undo', () => {
    render(<AgentActivityLog entries={[{ ...base, state: 'error', what: 'Stock count summary failed: Engine timeout' }]} />)
    expect(screen.getByText('Something went wrong')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
  })

  it('shows the first 10 rows and reveals the rest with Show more', () => {
    render(<AgentActivityLog entries={rows(12)} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(10)
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }))
    expect(screen.getAllByRole('listitem')).toHaveLength(12)
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull()
  })

  it('offers no Show more when everything fits', () => {
    render(<AgentActivityLog entries={rows(10)} />)
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull()
  })
})
