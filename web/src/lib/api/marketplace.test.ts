import { describe, expect, it } from 'vitest'
import { buildCloudUrl, mapPublicCatalogItem, type PublicCatalogItem } from './marketplace'

describe('Cloud marketplace URL construction', () => {
  it('does not duplicate the API prefix for the default same-origin base', () => {
    expect(buildCloudUrl('/api', '/api/cloud/tenants/workspace/packages', 'http://localhost:5175').toString())
      .toBe('http://localhost:5175/api/cloud/tenants/workspace/packages')
  })

  it('preserves the canonical path with an absolute Cloud base', () => {
    expect(buildCloudUrl('http://localhost:8081', '/api/cloud/marketplace', 'http://localhost:5175').toString())
      .toBe('http://localhost:8081/api/cloud/marketplace')
  })

  it('maps published catalog metadata to the marketplace card contract', () => {
    const item: PublicCatalogItem = {
      package_id: 'retail', release_id: 'retail-1.0.0', name: 'Retail starter',
      summary: 'Track sales and stock', category: 'Retail', version: '1.0.0',
      outcomes: ['Record sales and review stock'], requirements: ['Add your products before opening'],
      components: [{ release_id: 'pos-1.0.0', name: 'Point of sale', selection: 'required', includes: ['POS Sale', 'Register'], capabilities: ['sales.checkout'] }],
      engine_min_version: '1.0.0',
      updated_at: '2026-10-17T00:00:00Z',
    }
    expect(mapPublicCatalogItem(item)).toMatchObject({
      id: 'retail', name: 'Retail starter', version: '1.0.0', type: 'template',
      category: 'Retail', outcomes: ['Record sales and review stock'],
      requirements: ['Add your products before opening'], engine_min_version: '1.0.0',
      components: [{ release_id: 'pos-1.0.0', name: 'Point of sale', selection: 'required', includes: ['POS Sale', 'Register'], capabilities: ['sales.checkout'] }],
      review_status: 'published', state: 'published',
    })
  })
})
