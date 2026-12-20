import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('./client', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
    forBusinessScope: vi.fn(),
  },
}))

import {
  fetchDoctypes,
  fetchDoctypeSchema,
  createRole,
  saveDoctypeAndScreensDraft,
  saveUpdatedDoctypeDraft,
  deleteRole,
  savePermissions,
  withLists,
  fetchUserDirectory,
  fetchUserDirectoryByNames,
  fetchRollbackVersionPreview,
  rollbackVersion,
  isImmutableConfigVersion,
  selectRollbackTargetVersion,
  navigationQueryKey,
  fetchApplicationCatalog,
  applicationCatalogQueryKey,
} from './system'
import { api } from './client'

describe('navigation query scope', () => {
  it('uses the tenant path prefix to isolate navigation and capabilities', () => {
    vi.stubGlobal('window', { location: { pathname: '/s/acme/workspace', host: 'studio.example.test' } })
    try {
      expect(navigationQueryKey()).toEqual(['navigation', '/api|/s/acme'])
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe('actor application catalog', () => {
  const tenant = { tenant_id: 'tenant-a', kind: 'tenant' as const }
  const catalog = {
    revision: 1,
    business_scope: tenant,
    modules: [], published_queries: [], published_projections: [], published_operations: [], schemas: [],
    allowed_entity_choices: [], available_scopes: [tenant], blockers: [],
  }

  it('strictly decodes the authorized catalog and scopes its cache key by actor and business scope', async () => {
    vi.mocked(api.get).mockResolvedValueOnce(catalog)
    await expect(fetchApplicationCatalog()).resolves.toEqual(catalog)
    expect(applicationCatalogQueryKey(tenant, 'alice')).not.toEqual(applicationCatalogQueryKey(tenant, 'bob'))
    expect(applicationCatalogQueryKey(tenant, 'alice')).not.toEqual(applicationCatalogQueryKey({ tenant_id: 'tenant-b', kind: 'tenant' }, 'alice'))
    expect(applicationCatalogQueryKey({ tenant_id: 'tenant-a', kind: 'legal_entity', legal_entity_id: 'entity-a' }, 'alice'))
      .not.toEqual(applicationCatalogQueryKey({ tenant_id: 'tenant-a', kind: 'legal_entity', legal_entity_id: 'entity-b' }, 'alice'))
  })

  it('rejects incomplete catalog payloads', async () => {
    vi.mocked(api.get).mockResolvedValueOnce({ revision: 1 })
    await expect(fetchApplicationCatalog()).rejects.toThrow('Invalid Undakit contract: ApplicationCatalog')
  })
})

describe('user directory', () => {
  it('searches the bounded workspace directory by the visible label', async () => {
    const { api } = await import('./client')
    vi.mocked(api.get).mockResolvedValueOnce([])

    await fetchUserDirectory({ search: 'Alice Example', limit: 25 })

    expect(api.get).toHaveBeenCalledWith('/api/v1/system/user-directory', { q: 'Alice Example', limit: 25 })
  })

  it('resolves visible user labels for a bounded set of record rows in one request', async () => {
    const { api } = await import('./client')
    vi.mocked(api.get).mockResolvedValueOnce([])

    await fetchUserDirectoryByNames(['user-1', 'user-2'])

    expect(api.get).toHaveBeenCalledWith('/api/v1/system/user-directory', { names: 'user-1,user-2' })
  })
})

describe('doctype registry', () => {
  it('normalizes a null registry response for a new workspace to an empty list', async () => {
    const { api } = await import('./client')
    vi.mocked(api.get).mockResolvedValueOnce(null)

    await expect(fetchDoctypes()).resolves.toEqual([])
  })

  it('preserves existing workspace tables from the registry', async () => {
    const { api } = await import('./client')
    const doctypes = [{ name: 'Sale', fields: [] }]
    vi.mocked(api.get).mockResolvedValueOnce(doctypes)

    await expect(fetchDoctypes()).resolves.toEqual(doctypes)
  })
})

describe('versioned access drafts', () => {
  it('creates roles and saves permissions as inactive config drafts', async () => {
    vi.mocked(api.post).mockResolvedValueOnce({ version_id: 'draft-role', version_num: 8, status: 'Draft' })
    vi.mocked(api.put).mockResolvedValueOnce({ version_id: 'draft-access', version_num: 9, status: 'Draft' })
    const role = { name: 'Service Agent', workspace_access: true, description: 'Handles requests' }
    const permissions = [{
      doctype: 'Service Request', role: 'Service Agent', read: true, write: true,
      create: false, delete: false, submit: false, cancel: false, amend: false,
      export: false, import: false, report: false, if_owner: false,
    }]

    await expect(createRole(role)).resolves.toMatchObject({ version_id: 'draft-role', version_num: 8, status: 'Draft' })
    await expect(savePermissions(permissions, 'config-head-7')).resolves.toMatchObject({ version_id: 'draft-access', version_num: 9, status: 'Draft' })
    expect(api.post).toHaveBeenCalledWith('/api/v1/system/roles?activate=false', role)
    expect(api.put).toHaveBeenCalledWith('/api/v1/system/permissions?activate=false&expected_config_version_id=config-head-7', permissions)
  })

  it('stages role removal as a config draft', async () => {
    vi.mocked(api.delete).mockResolvedValueOnce({ version_id: 'draft-delete-role', version_num: 10, status: 'Draft' })
    await expect(deleteRole('Service Agent')).resolves.toMatchObject({ version_id: 'draft-delete-role', version_num: 10 })
    expect(api.delete).toHaveBeenCalledWith('/api/v1/system/roles/Service%20Agent?activate=false')
  })
})

describe('combined data object and screen drafts', () => {
  it('saves the DocType and generated screens as one Engine configuration draft', async () => {
    vi.mocked(api.post).mockClear()
    vi.mocked(api.post).mockResolvedValueOnce({
      proposal_id: 'wizard-proposal',
      draft_config_version_id: 'draft-service-request',
      version_num: 12,
      status: 'Draft',
      ordered_doctypes: ['Service Request'],
    })
    const doctype = { name: 'Service Request', module: 'Service Desk', fields: [] } as any
    const childDoctype = { name: 'Request Item', module: 'Service Desk', is_child_table: true, fields: [] } as any
    const views = [{ name: 'service-request-form', page_manifest: { metadata: { name: 'service-request-form' } } }]

    await expect(saveDoctypeAndScreensDraft(doctype, views, 'wizard-proposal', [childDoctype])).resolves.toMatchObject({
      draft_config_version_id: 'draft-service-request', status: 'Draft', version_num: 12,
    })
    expect(api.post).toHaveBeenCalledWith('/api/v1/system/config/drafts', {
      proposal_id: 'wizard-proposal', doctypes: [doctype, childDoctype], views,
    })
  })

  it('saves an existing DocType through the explicit reviewed update field', async () => {
    vi.mocked(api.post).mockClear()
    vi.mocked(api.post).mockResolvedValueOnce({
      proposal_id: 'studio-doctype-edit-test',
      draft_config_version_id: 'draft-edit',
      version_num: 13,
      status: 'Draft',
      ordered_doctypes: ['Service Request'],
    })
    const doctype = { name: 'Service Request', module: 'Service Desk', fields: [] } as any
    await expect(saveUpdatedDoctypeDraft(doctype, 'draft-head', 'active-base')).resolves.toMatchObject({
      draft_config_version_id: 'draft-edit', status: 'Draft',
    })
    expect(api.post).toHaveBeenCalledWith('/api/v1/system/config/drafts', expect.objectContaining({
      proposal_id: expect.stringMatching(/^studio-doctype-edit-/),
      draft_config_version_id: 'draft-head',
      base_config_version_id: 'active-base',
      doctypes: [],
      updated_doctypes: [doctype],
    }))
  })
})

afterEach(() => vi.unstubAllGlobals())

describe('config version rollback helpers', () => {
  it('scopes navigation cache keys by path-routed tenant', () => {
    vi.stubGlobal('window', { location: { pathname: '/s/acme/workspace', host: 'undakit.test' } })
    expect(navigationQueryKey()).toEqual(['navigation', '/api|/s/acme'])
  })
  it('scopes navigation cache keys by host-routed tenant', () => {
    vi.stubGlobal('window', { location: { pathname: '/workspace', host: 'acme.undakit.test' } })
    expect(navigationQueryKey()).toEqual(['navigation', '/api|acme.undakit.test'])
  })
  it('treats active and superseded versions as immutable', () => {
    expect(isImmutableConfigVersion({ status: 'Active' })).toBe(true)
    expect(isImmutableConfigVersion({ status: 'Superseded' })).toBe(true)
    expect(isImmutableConfigVersion({ status: 'Draft' })).toBe(false)
  })

  it('selects the newest immutable version for rollback', () => {
    const target = selectRollbackTargetVersion([
      { id: '1', site: 's', version: 1, created_at: '2026-08-13T00:00:00Z', created_by: 'a', label: 'v1', status: 'Draft' },
      { id: '2', site: 's', version: 2, created_at: '2026-08-13T00:00:00Z', created_by: 'a', label: 'v2', status: 'Active' },
      { id: '3', site: 's', version: 3, created_at: '2026-08-13T00:00:00Z', created_by: 'a', label: 'v3', status: 'Superseded' },
    ])

    expect(target?.id).toBe('3')
  })

  it('returns null when only drafts exist', () => {
    expect(selectRollbackTargetVersion([
      { id: '1', site: 's', version: 1, created_at: '2026-08-13T00:00:00Z', created_by: 'a', label: 'v1', status: 'Draft' },
    ])).toBeNull()
  })

  it('builds rollback preview and rollback endpoints for config versions', async () => {
    const { api } = await import('./client')
    vi.mocked(api.get).mockResolvedValueOnce({ version_id: '3', status: 'ok' })
    vi.mocked(api.post).mockResolvedValueOnce({ message: 'rolled back', status: 'Active' })

    await fetchRollbackVersionPreview('3')
    await rollbackVersion('3')

    expect(api.get).toHaveBeenCalledWith('/api/v1/system/config/versions/3/rollback-preview')
    expect(api.post).toHaveBeenCalledWith('/api/v1/system/config/versions/3/rollback', undefined, undefined, { 'Idempotency-Key': expect.any(String) })
  })

  it('reuses the rollback idempotency key after a failed request', async () => {
    const { api } = await import('./client')
    vi.mocked(api.post)
      .mockRejectedValueOnce(new Error('retry later'))
      .mockResolvedValueOnce({ message: 'rolled back', status: 'Active' })

    await expect(rollbackVersion('retry-target')).rejects.toThrow('retry later')
    await rollbackVersion('retry-target')
    const calls = vi.mocked(api.post).mock.calls.slice(-2) as unknown[][]
    const firstKey = (calls[0][3] as Record<string, string>)['Idempotency-Key']
    const retryKey = (calls[1][3] as Record<string, string>)['Idempotency-Key']
    expect(retryKey).toBe(firstKey)
  })
})

describe('record types with no fields', () => {
  const bare = { name: 'POS Sale', module: 'Selling and cash', is_submittable: false, is_child_table: false, is_single: false, track_changes: false, title_field: 'name', search_fields: '', sort_field: 'modified', sort_order: 'DESC', description: '' }

  afterEach(() => vi.clearAllMocks())

  it('turns null lists into arrays and leaves real ones alone', () => {
    expect(withLists({ ...bare, fields: null as never, doc_constraints: null as never })).toMatchObject({ fields: [], doc_constraints: [] })
    expect(withLists({ ...bare, fields: [{ fieldname: 'a' } as never] }).fields).toHaveLength(1)
    expect('doc_constraints' in withLists({ ...bare, fields: [] })).toBe(false)
  })

  it('the schema a page reads always has a fields array, as the Engine sent it for a type with none', async () => {
    // The shape the Engine returned for a record type published with no fields.
    vi.mocked(api.get).mockResolvedValueOnce({ doctype: { ...bare, fields: null, doc_constraints: null }, status: 'Draft', permissions: { read: true } })
    const schema = await fetchDoctypeSchema('pos-sale')
    expect(schema.doctype.fields.filter(() => true)).toEqual([])
    expect(schema.status).toBe('Draft')
    expect(schema.permissions).toEqual({ read: true })
  })

  it('the list does the same for every record type in it', async () => {
    vi.mocked(api.get).mockResolvedValueOnce([{ ...bare, fields: null }, { ...bare, name: 'Stock Item', fields: [] }])
    const all = await fetchDoctypes()
    expect(all.map((d) => d.fields)).toEqual([[], []])
  })
})
