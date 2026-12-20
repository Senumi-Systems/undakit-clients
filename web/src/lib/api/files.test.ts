import { afterEach, describe, expect, it, vi } from 'vitest'
import { attachmentUrl, fileUrl } from './files'

const at = (pathname: string) => vi.stubGlobal('window', { location: { pathname } })
const HOST = '/workspace/Sale'
const PATH = '/s/acme/workspace/Sale'

describe('attachment URLs', () => {
  afterEach(() => vi.unstubAllGlobals())

  it.each([
    ['host routing, stored key', HOST, 'sites/acme/files/2026/11/a b.png', '/api/files/sites/acme/files/2026/11/a%20b.png'],
    ['path routing, stored key', PATH, 'sites/acme/files/2026/11/a b.png', '/s/acme/api/files/sites/acme/files/2026/11/a%20b.png'],
    ['host routing, rooted file path', HOST, '/api/files/sites/acme/files/2026/11/i1.png', '/api/files/sites/acme/files/2026/11/i1.png'],
    ['path routing, rooted file path', PATH, '/api/files/sites/acme/files/2026/11/i1.png', '/s/acme/api/files/sites/acme/files/2026/11/i1.png'],
    ['path routing, already prefixed', PATH, '/s/acme/api/files/sites/acme/files/i1.png', '/s/acme/api/files/sites/acme/files/i1.png'],
    ['path routing, rooted path outside the API', PATH, '/images/logo.png', '/images/logo.png'],
    ['host routing, query string on a rooted path', HOST, '/api/files/a.png?v=2', '/api/files/a.png?v=2'],
    ['path routing, query string on a rooted path', PATH, '/api/files/a.png?v=2&w=64', '/s/acme/api/files/a.png?v=2&w=64'],
    ['path routing, query string on a stored key', PATH, 'sites/acme/a b.png?v=2', '/s/acme/api/files/sites/acme/a%20b.png?v=2'],
    ['path routing, fragment on a stored key', PATH, 'a.png#top', '/s/acme/api/files/a.png#top'],
    ['path routing, absolute URL', PATH, 'https://cdn.example.test/a.png?x=1', 'https://cdn.example.test/a.png?x=1'],
    ['host routing, absolute URL', HOST, 'http://cdn.example.test/a.png', 'http://cdn.example.test/a.png'],
    ['path routing, protocol-relative URL', PATH, '//cdn.example.test/a.png', '//cdn.example.test/a.png'],
    ['path routing, data URI', PATH, 'data:image/png;base64,AAAA', 'data:image/png;base64,AAAA'],
    ['path routing, blob URL', PATH, 'blob:http://localhost/1-2', 'blob:http://localhost/1-2'],
    ['path routing, surrounding whitespace', PATH, '  sites/acme/a.png ', '/s/acme/api/files/sites/acme/a.png'],
    ['path routing, empty', PATH, '   ', ''],
  ])('%s', (_name, location, stored, expected) => {
    at(location)
    expect(attachmentUrl(stored)).toBe(expected)
  })

  it('serves a stored key through the tenant path prefix', () => {
    at(PATH)
    expect(fileUrl('sites/acme/a.png')).toBe('/s/acme/api/files/sites/acme/a.png')
    at(HOST)
    expect(fileUrl('sites/acme/a.png')).toBe('/api/files/sites/acme/a.png')
  })
})
