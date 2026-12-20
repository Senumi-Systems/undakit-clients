import { describe, expect, it } from 'vitest'
import { DEFAULT_DEV_CLOUD_ORIGINS, devCloudOrigins } from './dev-cors-origins'

const defaults = [...DEFAULT_DEV_CLOUD_ORIGINS]

describe('devCloudOrigins', () => {
  it('keeps the default list unchanged', () => {
    expect(defaults).toEqual([
      'http://localhost:8081',
      'http://127.0.0.1:8081',
      'http://localhost:5174',
      'http://127.0.0.1:5174',
      'http://localhost:5176',
      'http://127.0.0.1:5176',
    ])
  })

  const cases: Array<{ name: string; input: string | undefined; want: string[] }> = [
    { name: 'undefined returns defaults only', input: undefined, want: [] },
    { name: 'empty string returns defaults only', input: '', want: [] },
    { name: 'only commas and whitespace', input: ' , ,, ', want: [] },
    { name: 'single extra origin', input: 'http://localhost:18081', want: ['http://localhost:18081'] },
    {
      name: 'multiple extra origins keep order',
      input: 'http://localhost:18081,https://cloud.example.test',
      want: ['http://localhost:18081', 'https://cloud.example.test'],
    },
    { name: 'duplicate extras collapse', input: 'http://localhost:18081,http://localhost:18081', want: ['http://localhost:18081'] },
    { name: 'extra equal to a default is not repeated', input: 'http://localhost:5174', want: [] },
    {
      name: 'trailing slash is normalised and deduplicated',
      input: 'http://localhost:18081/, http://localhost:18081',
      want: ['http://localhost:18081'],
    },
    { name: 'whitespace and empty entries are dropped', input: '  http://localhost:18081 ,, \t http://127.0.0.1:18081  ,', want: ['http://localhost:18081', 'http://127.0.0.1:18081'] },
    { name: 'wildcard is rejected', input: '*', want: [] },
    { name: 'wildcard host is rejected', input: 'https://*.example.test', want: [] },
    { name: 'wildcard among valid entries is rejected only', input: 'http://localhost:18081,*', want: ['http://localhost:18081'] },
    { name: 'garbage is ignored', input: 'not a url,localhost:18081,://x,javascript:alert(1)', want: [] },
    { name: 'non-http schemes are ignored', input: 'ftp://localhost:21,file:///etc/passwd,ws://localhost:1', want: [] },
    { name: 'paths, queries, hashes and credentials are ignored', input: 'http://localhost:1/path,http://localhost:2?x=1,http://localhost:3#h,http://u:p@localhost:4', want: [] },
    { name: 'null origin literal is ignored', input: 'null', want: [] },
  ]

  it.each(cases)('$name', ({ input, want }) => {
    expect(devCloudOrigins(input)).toEqual([...defaults, ...want])
  })
})
