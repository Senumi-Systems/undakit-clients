import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { QueryUnavailable } from './QueryUnavailable'

describe('QueryUnavailable', () => {
  it('explains the failure inline with a retry and never shows the raw Engine error', () => {
    const html = renderToStaticMarkup(<QueryUnavailable hasInputs={false} onRetry={() => undefined} />)
    expect(html).toContain('could not be loaded')
    expect(html).toContain('Retry')
    expect(html).not.toContain('Published query could not be completed')
  })
})
