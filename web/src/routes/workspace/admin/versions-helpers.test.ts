import { describe, expect, it } from 'vitest'
import { getPreviewImpactSummary, getReadableChangeMessage, getReadableSectionChangeMessage, getReadableVersionLabel, getVersionAuthorLabel, getVersionConfirmDescription, getVersionConfirmLabel, getVersionConfirmTitle } from './versions-helpers'

describe('version confirmation copy', () => {
  it('exposes rollback-specific dialog copy', () => {
    expect(getVersionConfirmTitle('rollback')).toBe('Restore an earlier version')
    expect(getVersionConfirmDescription('rollback', null)).toBe('Restore this earlier setup. It will replace the current one after you review the changes.')
    expect(getVersionConfirmLabel('rollback')).toBe('Restore')
  })

  it('prefers explicit dialog errors over action copy', () => {
    expect(getVersionConfirmDescription('rollback', 'Preview unavailable')).toBe('Preview unavailable')
  })

  it('replaces generated proposal IDs with plain change labels', () => {
    expect(getReadableVersionLabel('Proposal setup-abc123-uuid configuration draft')).toBe('Workspace setup draft')
    expect(getReadableVersionLabel('')).toBe('Workspace change')
  })

  it('hides internal identity IDs from the change list', () => {
    expect(getVersionAuthorLabel('usr_abc123', 'usr_abc123')).toBe('You')
    expect(getVersionAuthorLabel('usr_other')).toBe('A workspace member')
  })

  it('uses familiar table and column names in change summaries', () => {
    expect(getReadableChangeMessage({ type: 'doctype_added', doctype: 'ExpenseEntry', message: 'DocType "ExpenseEntry" added' }))
      .toBe('Table “Expense Entry” added.')
    expect(getReadableChangeMessage({ type: 'field_added', doctype: 'ExpenseEntry', field: 'paid_by', message: 'Field "paid_by" added to ExpenseEntry' }))
      .toBe('Column “Paid By” added to “Expense Entry”.')
    expect(getReadableChangeMessage({ type: 'field_required_changed', doctype: 'ExpenseEntry', field: 'amount', message: 'Field "amount" is now required', breaking: true }))
      .toBe('Column “Amount” in “Expense Entry” is required; existing rows may need a value.')
  })
})

describe('getReadableSectionChangeMessage', () => {
  it('describes role changes in plain language', () => {
    expect(getReadableSectionChangeMessage({ section: 'roles', change: 'modified', name: 'Shop Owner' }))
      .toBe('Role “Shop Owner” updated.')
  })

  it('shows which role and table had access changed', () => {
    expect(getReadableSectionChangeMessage({ section: 'permissions', change: 'modified', name: 'Stock Count|Shop Staff' }))
      .toBe('Access for Shop Staff on Stock Count updated.')
  })
})

describe('getPreviewImpactSummary', () => {
  it('explains table and workspace changes without the legacy contradictory count', () => {
    expect(getPreviewImpactSummary([{ type: 'field_added' }], [
      { section: 'roles' },
      { section: 'permissions' },
      { section: 'workflows' },
      { section: 'permissions' },
    ])).toBe('1 table change and 4 workspace changes across 3 areas.')
  })

  it('makes an empty preview explicit', () => {
    expect(getPreviewImpactSummary([], [])).toBe('No configuration changes detected.')
  })
})
