import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import AdminImportPage from './import'

vi.mock('@/components/ui/select-field', async () => (await import('@/test/native-select-stub')).nativeSelectModule)
import type { DocType } from '@/types/undakit'

const dt = (name: string, over: Partial<DocType> = {}) => ({ name, module: 'm', is_submittable: false, is_child_table: false, is_single: false, track_changes: false, title_field: 'name', search_fields: '', sort_field: '', sort_order: '', description: '', fields: [], ...over }) as DocType

function render(doctypes: DocType[]) {
  const client = new QueryClient()
  client.setQueryData(['doctypes'], doctypes)
  return renderToStaticMarkup(<QueryClientProvider client={client}><AdminImportPage /></QueryClientProvider>)
}

describe('Import page target picker', () => {
  const html = render([
    dt('Catalogue Entry', { module_owner_id: 'm1', module_ownership_mode: 'crud' }),
    dt('Group'),
    dt('Ledger Entry', { module_owner_id: 'm1', module_ownership_mode: 'commands_only' }),
    dt('Entry Line', { is_child_table: true }),
  ])
  it('offers crud-mode owned DocTypes as choice cards, with their first fields', () => {
    expect(html).toContain('aria-label="What are you importing?"')
    expect(html).toContain('Catalogue Entry')
    expect(html).toContain('Group')
  })
  it('does not offer commands_only or child DocTypes, and explains why in one line', () => {
    expect(html).not.toContain('Ledger Entry</')
    expect(html).not.toContain('Entry Line</')
    expect(html).toContain('Ledger Entry is changed through operations, so it cannot be imported as records.')
  })
  it('shows no explanation when nothing is operation-only', () => {
    expect(render([dt('Group')])).not.toContain('changed through operations')
  })
})
