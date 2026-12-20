import { describe, expect, it } from 'vitest'
import { createBlankPageManifest } from '../schema/page'
import { acceptGeneratedPage, createGeneratedRevision, validateGeneratedPage, type GeneratedTenantConfig } from './generated-page'

const tenant: GeneratedTenantConfig = {
  tenantId: 'tenant-a',
  theme: 'zinc',
  allowedComponents: ['franken_card'],
}

function manifestWith(component: string) {
  const manifest = createBlankPageManifest()
  return {
    ...manifest,
    metadata: { ...manifest.metadata, name: 'Generated page' },
    spec: {
      ...manifest.spec,
      layout: {
        ...manifest.spec.layout,
        children: [{ id: 'block', component, version: 1, region: 'main', position: 0, props: {} }],
      },
    },
  }
}

describe('generated page policy', () => {
  it('accepts only tenant-enabled component types', () => {
    expect(validateGeneratedPage(manifestWith('franken_card'), tenant)).toEqual([])
    expect(validateGeneratedPage(manifestWith('franken_button'), tenant)).toEqual([
      expect.objectContaining({ message: 'franken_button is not enabled for generated pages.' }),
    ])
  })

  it('rejects invalid generated pages before rendering', () => {
    expect(acceptGeneratedPage(manifestWith('franken_button'), tenant).manifest).toBeNull()
  })

  it('creates tenant-scoped draft revisions', () => {
    const revision = createGeneratedRevision(manifestWith('franken_card'), tenant, 4)
    expect(revision).toMatchObject({ revision: 4, state: 'draft', tenantId: 'tenant-a' })
    expect(revision.updatedAt).toEqual(expect.any(String))
  })
})
