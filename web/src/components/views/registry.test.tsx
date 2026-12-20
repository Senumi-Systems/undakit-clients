import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { formatDisplayNumber } from '@/lib/formatters'
import type { ViewComponentProps } from './registry'
import { recordCreateAction } from './record-create'
import { formatTableDate } from './table-format'
import { isCheckedValue, quickEntryInputType } from './record-table-cell'
import { classifyInlineCellConflict, formatRecordValue, getRecordCardContent, quickEntryKeyboardAction, resolveComponentEntry, resolveRecordTableTitle, resolveRecordTableTitleValue, resolveUserLabel, selectUsefulTableColumns, summarizeRecordTableChildren } from './registry'

describe('record create requests', () => {
  it.each([
    ['a creator with quick entry opens the rows', 'Sale', { canCreate: true, canQuickCreate: true, compact: false, touchPhone: false }, 'quick_entry'],
    ['a creator without quick entry goes to the form', 'Sale', { canCreate: true, canQuickCreate: false, compact: false, touchPhone: false }, 'new_form'],
    ['a creator on a touch phone goes to the form, not grid rows', 'Sale', { canCreate: true, canQuickCreate: true, compact: false, touchPhone: true }, 'new_form'],
    ['a reader is ignored', 'Sale', { canCreate: false, canQuickCreate: false, compact: false, touchPhone: false }, null],
    ['a compact side table is ignored', 'Sale', { canCreate: true, canQuickCreate: true, compact: true, touchPhone: false }, null],
    ['another DocType is ignored', 'Customer', { canCreate: true, canQuickCreate: true, compact: false, touchPhone: false }, null],
  ])('%s', (_name, requested, access, expected) => {
    expect(recordCreateAction(requested, 'Sale', access)).toBe(expected)
  })
})

describe('component registry', () => {
  it('renders assigned users by the same visible label used in the picker', () => {
    expect(resolveUserLabel('user-1', [
      { name: 'user-1', full_name: 'Alice Example', email: 'alice@example.test' },
    ])).toBe('Alice Example')
  })

  it('does not display an opaque user ID when its account is unavailable', () => {
    expect(resolveUserLabel('user-1', [])).toBe('Workspace user unavailable')
  })

  it('uses the configured record title and subtitle on generated cards', () => {
    expect(getRecordCardContent({ name: 'INV-0042', item_name: 'Green tea', category: 'Drinks', quantity: 8 }, { title: 'item_name', subtitle: 'category' })).toEqual({
      title: 'Green tea',
      subtitle: 'Drinks',
      preview: [['quantity', 8]],
    })
  })

  it('uses the configured title and gives older records a readable date fallback', () => {
    const fields = [
      { fieldname: 'reference', fieldtype: 'Data', label: 'Receipt', in_list_view: true, hidden: false },
      { fieldname: 'sale_datetime', fieldtype: 'Datetime', label: 'Sale Date', in_list_view: true, hidden: false },
    ] as any[]
    expect(resolveRecordTableTitleValue({ reference: 'POS-123' }, 'reference', fields, 'Sale')).toBe('POS-123')
    expect(resolveRecordTableTitleValue({ sale_datetime: '2026-10-31T09:49:54Z' }, 'reference', fields, 'Sale')).toContain('Sale · ')
  })

  it('summarizes child rows with resolved linked titles, quantities, and amounts', () => {
    const childDoctype = {
      title_field: 'product',
      fields: [
        { fieldname: 'product', fieldtype: 'Link', options: 'Product' },
        { fieldname: 'quantity', fieldtype: 'Int' },
        { fieldname: 'line_amount', fieldtype: 'Currency' },
      ],
    } as any
    const lines = summarizeRecordTableChildren([
      { product: 'PROD-0001', quantity: 2, line_amount: 200 },
    ], childDoctype, (doctype, name) => doctype === 'Product' && name === 'PROD-0001' ? 'Green tea' : undefined)
    expect(lines[0]).toContain('Green tea × 2')
    expect(lines[0]).toContain('200')
    expect(lines[0]).not.toContain('PROD-0001')
  })

  it('formats currency fields using the workspace currency', () => {
    expect(formatRecordValue(280, { fieldname: 'unit_cost', fieldtype: 'Currency' }, 'KES')).toContain('KES')
    expect(formatRecordValue('', { fieldname: 'unit_cost', fieldtype: 'Currency' }, 'KES')).toBe('—')
  })

  it.each([
    ['site precision 0 drops the decimals', 2728, undefined, 0, 'KES 2,728'],
    ['field precision wins over the site', 2728, 1, 0, 'KES 2,728.0'],
    ['no precision anywhere keeps 2 decimals', 2728, undefined, undefined, 'KES 2,728.00'],
  ])('money cells follow the precision rule: %s', (_name, value, fieldPrecision, sitePrecision, expected) => {
    const field = { fieldname: 'owes', fieldtype: 'Currency' as const, precision: fieldPrecision }
    expect(formatRecordValue(value, field, 'KES', sitePrecision).replace(/\u00a0/g, ' ')).toBe(expected)
  })

  it.each([
    ['this year: day and short month', '2026-11-14', 'Date', '14 Nov'],
    ['an earlier year adds the year', '2025-01-03', 'Date', '3 Jan 2025'],
    ['a datetime adds the time', '2026-11-14T09:30:00', 'Datetime', '14 Nov 09:30'],
  ])('table dates read as a short day and month: %s', (_name, value, fieldtype, expected) => {
    expect(formatTableDate(value, fieldtype, new Date('2026-11-17T12:00:00'))).toBe(expected)
  })

  it('shows checkbox fields as readable values and normalizes stored flags', () => {
    const field = { fieldname: 'active', fieldtype: 'Check' as const }
    expect(formatRecordValue(1, field)).toBe('Yes')
    expect(formatRecordValue('0', field)).toBe('No')
    expect(formatRecordValue(false, field)).toBe('No')
    expect(isCheckedValue('1')).toBe(true)
    expect(isCheckedValue('false')).toBe(false)
  })

  it('formats stored time values without database precision noise', () => {
    expect(formatRecordValue('15:00:00.000000', { fieldname: 'time', fieldtype: 'Time' })).toBe('15:00')
  })

  it('automatically keeps non-overlapping cell edits safe and flags only same-cell changes', () => {
    expect(classifyInlineCellConflict('Open', 'Packed', 'Open')).toBe('retry_latest')
    expect(classifyInlineCellConflict('Open', 'Packed', 'Packed')).toBe('already_saved')
    expect(classifyInlineCellConflict('Open', 'Packed', 'Cancelled')).toBe('review')
  })

  it('keeps spreadsheet entry moving across and into new rows', () => {
    expect(quickEntryKeyboardAction('Tab', false, 0, 1, 0, 3)).toBe('next_cell')
    expect(quickEntryKeyboardAction('Enter', false, 0, 2, 2, 3)).toBe('next_row')
    expect(quickEntryKeyboardAction('Tab', false, 0, 1, 2, 3)).toBe('append_row')
    expect(quickEntryKeyboardAction('Enter', false, 0, 1, 2, 3)).toBe('save')
    expect(quickEntryKeyboardAction('Tab', true, 0, 1, 0, 3)).toBeNull()
  })

  it('uses a native time input for appointment spreadsheet entry', () => {
    expect(quickEntryInputType({ fieldtype: 'Time' })).toBe('time')
  })

  it('uses the generated record type instead of a generic renderer label', () => {
    expect(resolveRecordTableTitle('record table', 'Chore')).toBe('All Chores')
    expect(resolveRecordTableTitle(undefined, 'Family Member')).toBe('All Family Members')
    expect(resolveRecordTableTitle('Recent records', 'Chore', true)).toBe('Recent records')
    expect(resolveRecordTableTitle('All Billses', 'Bills')).toBe('All Bills')
    expect(resolveRecordTableTitle(undefined, 'Address')).toBe('All Addresses')
  })

  it('fills thin generated table configs with useful visible fields', () => {
    const fields = [
      {fieldname:'sale_date',fieldtype:'Date',label:'Sale Date',in_list_view:true},
      {fieldname:'customer',fieldtype:'Data',label:'Customer'},
      {fieldname:'total_amount',fieldtype:'Currency',label:'Total Amount'},
      {fieldname:'status',fieldtype:'Select',label:'Status'},
      {fieldname:'secret',fieldtype:'Password',label:'Secret'},
      {fieldname:'metadata',fieldtype:'JSON',label:'Metadata'},
      {fieldname:'internal_notes',fieldtype:'Data',label:'Internal Notes',hidden:true},
    ] as any[]
    expect(selectUsefulTableColumns(['sale_date'], fields, 'sale_date')).toEqual(['sale_date','total_amount','customer','status'])
    expect(selectUsefulTableColumns(['sale_date','customer','total_amount'], fields, 'sale_date')).toEqual(['sale_date','customer','total_amount'])
  })

  it('resolves supported components', () => {
    expect(resolveComponentEntry('record_table')).toBeDefined()
    expect(resolveComponentEntry('chart')).toBeDefined()
  })

  it('fails closed when required capabilities are missing', () => {
    expect(resolveComponentEntry('chart', ['dashboard'])).toBeUndefined()
    expect(resolveComponentEntry('chart', ['charts'])).toBeDefined()
  })

  it('returns no entry for unknown component types', () => {
    expect(resolveComponentEntry('not-a-real-component')).toBeUndefined()
  })
})

describe('insights panel', () => {
  const renderInsights = (data: unknown) => {
    const entry = resolveComponentEntry('insights_panel')
    const Panel = entry!.component
    const config = { label: 'What changed' } as unknown as ViewComponentProps['config']
    return renderToStaticMarkup(<Panel config={config} data={data} onAction={() => undefined} />)
  }
  const frame = 'class="p-3.5 rounded-ws-card bg-ws-paper border border-ws-line flex flex-col gap-2 text-[13px]"'

  it.each([
    ['stats and a distribution', { total_sales: 12, by_status: { Open: 4, Closed: 8 } }, ['<strong class="text-[13px]">by status</strong>']],
    ['stats only', { total_sales: 12 }, []],
    ['a trend', { total_sales: 12, trend: [{ bucket: '2026-11-16', value: 3 }] }, ['<strong class="text-[13px]">Trend</strong>']],
  ])('is one framed card for %s', (_, data, sections) => {
    const markup = renderInsights(data)
    expect(markup).toContain(`<div ${frame}><strong>What changed</strong><div class="flex flex-col gap-3">`)
    expect(markup.split(frame)).toHaveLength(2)
    expect(markup).toContain('total sales')
    sections.forEach((section) => expect(markup).toContain(section))
    expect(markup).not.toContain('uk-card')
    expect(markup).not.toContain('No insights yet')
  })

  it('groups large stat values with the shared number formatter', () => {
    const markup = renderInsights({ total_sales: 186400 })
    expect(markup).toContain(formatDisplayNumber(186400))
    expect(markup).not.toContain('>186400<')
  })

  it.each([
    ['an empty payload', {}],
    ['a payload with no numbers or series', { name: 'Ada' }],
  ])('shows the dashed empty state for %s', (_, data) => {
    const markup = renderInsights(data)
    expect(markup).toContain('border-dashed border-ws-line-control')
    expect(markup).toContain('<strong class="text-sm">No insights yet</strong>')
    expect(markup).toContain('<span class="text-xs text-ws-ink-3">Insights appear when there are records.</span>')
    expect(markup).not.toContain('bg-ws-paper')
  })
})
