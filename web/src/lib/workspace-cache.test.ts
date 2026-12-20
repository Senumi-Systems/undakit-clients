import { QueryClient, QueryObserver } from '@tanstack/react-query'
import { afterEach, describe, expect, it } from 'vitest'
import { removeStaleWorkspaceQueries } from './workspace-cache'

describe('workspace query cleanup', () => {
  let client: QueryClient | undefined

  afterEach(() => {
    client?.clear()
    client = undefined
  })

  it('removes stale tenant projections and preserves active navigation', () => {
    client = new QueryClient()
    client.setQueryData(['navigation', '/s/old'], { tenant: 'old' })
    client.setQueryData(['navigation', '/s/new'], { tenant: 'new' })
    client.setQueryData(['requests', '/s/old', 'alice'], { items: ['private-old'] })
    client.setQueryData(['resource', 'Invoice'], { rows: ['private-old'] })

    removeStaleWorkspaceQueries(client, '/s/new')

    expect(client.getQueryData(['navigation', '/s/new'])).toEqual({ tenant: 'new' })
    expect(client.getQueryData(['navigation', '/s/old'])).toBeUndefined()
    expect(client.getQueryData(['requests', '/s/old', 'alice'])).toBeUndefined()
    expect(client.getQueryData(['resource', 'Invoice'])).toBeUndefined()
  })

  it('keeps an active projection while evicting inactive projections during a scope change', async () => {
    client = new QueryClient()
    client.setQueryData(['requests', '/s/old', 'alice'], { items: ['private-old'] })
    const activeKey = ['requests', '/s/new', 'bob'] as const
    let finishRequest: ((page: { items: string[] }) => void) | undefined
    const observer = new QueryObserver(client, {
      queryKey: activeKey,
      queryFn: () => new Promise<{ items: string[] }>((resolve) => { finishRequest = resolve }),
      retry: false,
    })
    const unsubscribe = observer.subscribe(() => undefined)
    const request = observer.refetch()

    expect(finishRequest).toBeTypeOf('function')

    removeStaleWorkspaceQueries(client, '/s/new')
    finishRequest!({ items: ['fresh'] })
    await request

    expect(observer.getCurrentResult().data).toEqual({ items: ['fresh'] })
    expect(client.getQueryData(['requests', '/s/old', 'alice'])).toBeUndefined()
    unsubscribe()
  })
})
