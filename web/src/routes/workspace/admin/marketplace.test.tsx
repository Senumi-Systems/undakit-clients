import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const useQueryMock = vi.hoisted(() => vi.fn())

vi.mock('@tanstack/react-query', () => ({ useQuery: useQueryMock }))
vi.mock('@/lib/api/marketplace', () => ({ fetchMarketplace: vi.fn() }))

import MarketplacePage from './marketplace'

const modules = [
  { id: 'money', name: 'Money tools', version: '1.0.0', category: 'Money', summary: 'Track expenses', outcomes: [], components: [] },
  { id: 'stock', name: 'Stock tools', version: '1.0.0', category: 'Stock', summary: 'Track shelves', outcomes: [], components: [] },
]

function render(data: unknown) {
  useQueryMock.mockReset()
  useQueryMock.mockReturnValue({ isLoading: false, isError: false, isFetching: false, data })
  return renderToStaticMarkup(<MarketplacePage />)
}

describe('module store browse', () => {
  beforeEach(() => useQueryMock.mockReset())

  it('shows search, a category group and one library button per module', () => {
    const markup = render(modules)
    expect(markup).not.toContain('Module store')
    expect(markup).toContain('text-[13px] text-ws-ink-3">Browse, preview what a module adds')
    expect(markup).toContain('aria-label="Search modules"')
    expect(markup).toContain('role="group" aria-label="Module categories"')
    expect(markup).toContain('aria-pressed="true"')
    expect(markup).toContain('>Money</button>')
    expect(markup).toContain('>Stock</button>')
    expect(markup.match(/>See what it adds</g)?.length).toBe(2)
    expect(markup).toContain('grid-cols-1')
  })

  it('shows the error state with a retry button when the catalog fails', () => {
    useQueryMock.mockReset()
    useQueryMock.mockReturnValue({ isLoading: false, isError: true, isFetching: false, refetch: vi.fn(), data: undefined })
    const markup = renderToStaticMarkup(<MarketplacePage />)
    expect(markup).toContain('Modules could not be loaded')
    expect(markup).toContain('>Try again</button>')
  })

  it('shows an empty catalog without search', () => {
    const markup = render([])
    expect(markup).toContain('No modules are available yet.')
    expect(markup).not.toContain('aria-label="Search modules"')
  })
})
