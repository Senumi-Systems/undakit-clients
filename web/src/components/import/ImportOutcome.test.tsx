import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ImportDone, ImportRunning } from './ImportOutcome'
import type { ImportReport } from '@/lib/api/csv-import'

const report = (succeeded: number, failed: number): ImportReport => ({ import_id: 'i', total: succeeded + failed, succeeded, failed, dry_run: false, rows: [] })

describe('ImportRunning', () => {
  it.each([
    [1, 'Importing 1 row'],
    [214, 'Importing 214 rows'],
  ])('names the %i rows and never claims a percentage', (rows, label) => {
    const html = renderToStaticMarkup(<ImportRunning rows={rows} />)
    expect(html).toContain(label)
    expect(html).toContain('Keep this page open until it finishes.')
    expect(html).not.toContain('%')
  })
})

describe('ImportDone', () => {
  it.each([
    [{ succeeded: 201, failed: 0 }, '201 rows imported', 'rows were left out'],
    [{ succeeded: 1, failed: 1 }, '1 row imported', '1 row was left out'],
    [{ succeeded: 2, failed: 3 }, '2 rows imported', '3 rows were left out'],
  ])('counts what the Engine wrote (%o)', (counts, title, left) => {
    const html = renderToStaticMarkup(<ImportDone report={report(counts.succeeded, counts.failed)} onAgain={vi.fn()} />)
    expect(html).toContain(title)
    expect(html.includes(left)).toBe(counts.failed > 0)
    expect(html).not.toContain('Undo')
  })
})
