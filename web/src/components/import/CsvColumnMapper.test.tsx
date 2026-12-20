import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { CsvColumnMapper } from './CsvColumnMapper'
import type { Field } from '@/types/undakit'

const f = (fieldname: string, fieldtype = 'Data', reqd = false) => ({ fieldname, label: fieldname, fieldtype, reqd }) as Field

describe('CsvColumnMapper', () => {
  it('renders a row per column and hides layout fields', () => {
    const html = renderToStaticMarkup(
      <CsvColumnMapper header={['a', 'b']} fields={[f('x', 'Data', true), f('y'), f('sec', 'Section Break')]} mapping={{ a: 'y' }} onChange={() => {}} />,
    )
    expect(html).toContain('aria-label="Field for a"')
    expect(html).toContain('aria-label="Field for b"')
    expect(html).not.toContain('>sec<')
  })
})
