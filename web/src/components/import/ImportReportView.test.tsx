import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ImportReportView } from './ImportReportView'

describe('ImportReportView', () => {
  it('shows counts and row errors with field', () => {
    const html = renderToStaticMarkup(<ImportReportView report={{ import_id: 'i', total: 2, succeeded: 1, failed: 1, dry_run: true, rows: [
      { row: 1, ok: true }, { row: 2, ok: false, error: { message: 'bad number', details: { field: 'price' } } }] }} />)
    expect(html).toContain('valid')
    expect(html).toContain('price')
    expect(html).toContain('bad number')
  })
  it('labels an applied import', () => {
    const html = renderToStaticMarkup(<ImportReportView report={{ import_id: 'i', total: 1, succeeded: 1, failed: 0, dry_run: false, rows: [{ row: 1, ok: true }] }} />)
    expect(html).toContain('Imported')
    expect(html).toContain('created')
  })
  it('words link failures with the column and value', () => {
    const html = renderToStaticMarkup(<ImportReportView mapping={{ Category: 'category' }} report={{ import_id: 'i', total: 1, succeeded: 0, failed: 1, dry_run: true, rows: [
      { row: 2, ok: false, error: { message: 'import.link_unresolved: no Group named "Grocery" (create it first)', details: { field: 'category' } } }] }} />)
    expect(html).toContain('Row 2: Category &quot;Grocery&quot; was not found. Import Group records first.')
  })
})
