import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ImportDropZone } from './ImportDropZone'

describe('ImportDropZone', () => {
  it('states the Engine limits before any file is dropped', () => {
    const html = renderToStaticMarkup(<ImportDropZone onFile={() => {}} />)
    expect(html).toContain('Drop a CSV file here')
    expect(html).toContain('CSV only, up to 5,000 rows and 5 MB.')
    expect(html).toContain('The first row should be the column names.')
    expect(html).toContain('accept=".csv,text/csv"')
    expect(html).not.toContain('role="alert"')
  })
})
