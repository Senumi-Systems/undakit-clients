// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import type { RecordHistoryEntry } from '@/lib/api/resources'
import { RecordActivity } from './RecordActivity'

afterEach(() => cleanup())

const LABELS = new Map([['joseph@example.test', 'Joseph K.']])

describe('record activity', () => {
  it.each([
    { name: 'a created entry', entry: { action: 'created', changes: [] }, text: 'Record created' },
    { name: 'a deleted entry', entry: { action: 'deleted', changes: [] }, text: 'Record deleted' },
    { name: 'an update names the changed fields', entry: { action: 'updated', changes: [{ field_label: 'Phone', field_type: 'Data', before: '1', after: '2' }, { field_label: 'Group', field_type: 'Select', before: 'Retail', after: 'Wholesale' }] }, text: 'Changed Phone, Group' },
    { name: 'an update with no field list reads as updated', entry: { action: 'updated', changes: [] }, text: 'Record updated' },
  ])('describes $name', ({ entry, text }) => {
    render(<RecordActivity entries={[{ actor: 'joseph@example.test', created_at: '2026-11-14T15:02:00Z', ...entry } as RecordHistoryEntry]} labels={LABELS} />)
    expect(screen.getByText(text)).toBeTruthy()
  })

  it('names the actor from the directory and shows initials as the avatar', () => {
    render(<RecordActivity entries={[{ actor: 'joseph@example.test', action: 'created', created_at: '2026-11-14T15:02:00Z', changes: [] }]} labels={LABELS} />)
    const item = screen.getByRole('listitem')
    expect(within(item).getByText('Joseph K.')).toBeTruthy()
    expect(within(item).getByText('JK')).toBeTruthy()
  })

  it('reads an entry with no actor as System with a dot avatar', () => {
    render(<RecordActivity entries={[{ actor: '', action: 'created', created_at: '2026-10-03T09:00:00Z', changes: [] }]} labels={LABELS} />)
    const item = screen.getByRole('listitem')
    expect(within(item).getByText('System')).toBeTruthy()
    expect(within(item).getByText('•')).toBeTruthy()
  })

  it('falls back to the actor ID when the directory has no name for it', () => {
    render(<RecordActivity entries={[{ actor: 'unknown@example.test', action: 'created', created_at: '2026-11-14T15:02:00Z', changes: [] }]} labels={LABELS} />)
    expect(screen.getByText('unknown@example.test')).toBeTruthy()
  })

  it('shows record email events as inline text without a profile avatar', () => {
    render(<RecordActivity entries={[{ actor: 'joseph@example.test', action: 'emailed', recipient: 'as***@gmail.com', summary: 'Sent via email to as***@gmail.com successfully', created_at: '2026-11-14T15:02:00Z', changes: [] }]} labels={LABELS} />)
    const item = screen.getByRole('listitem')
    expect(within(item).getByText('Sent via email to as***@gmail.com successfully')).toBeTruthy()
    expect(within(item).getByText('Joseph K.')).toBeTruthy()
    expect(within(item).queryByText('JK')).toBeNull()
  })

  it('says so when the record has no activity yet', () => {
    render(<RecordActivity entries={[]} labels={LABELS} />)
    expect(screen.getByRole('status').textContent).toBe('No activity yet.')
  })
})
