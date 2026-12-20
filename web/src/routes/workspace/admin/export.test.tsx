import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import AdminExportPage from './export'
import type { DocType } from '@/types/undakit'

const dt = (name: string, over: Partial<DocType> = {}) => ({ name, module: 'm', is_submittable: false, is_child_table: false, is_single: false, track_changes: false, title_field: 'name', search_fields: '', sort_field: '', sort_order: '', description: '', fields: [], ...over }) as DocType

function render(doctypes: DocType[]) {
  const client = new QueryClient()
  client.setQueryData(['doctypes'], doctypes)
  return renderToStaticMarkup(<QueryClientProvider client={client}><AdminExportPage /></QueryClientProvider>)
}

describe('Export page', () => {
  const html = render([
    dt('Customer'),
    dt('Sale Line', { is_child_table: true }),
    dt('Catalogue Entry', { module_owner_id: 'm1', module_access: 'private' }),
  ])

  it('offers each readable record type as a table, never child tables or owner-controlled ones', () => {
    expect(html).toContain('What to include')
    expect(html).toContain('Customer')
    expect(html).not.toContain('Sale Line')
    expect(html).not.toContain('Catalogue Entry')
  })

  it('offers only CSV, and asks for the dates', () => {
    expect(html).toContain('>CSV<')
    expect(html).not.toContain('Excel')
    expect(html).not.toContain('PDF')
    expect(html).toContain('From')
    expect(html).toContain('To')
  })

  it('says what will be downloaded, and cannot download with no table chosen', () => {
    expect(html).toContain('Choose at least one table.')
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Download export/)
  })
})
