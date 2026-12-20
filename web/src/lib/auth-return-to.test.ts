import { describe, expect, it } from 'vitest'
import { authReturnTo, validateAuthReturnTo } from './auth-return-to'

describe('validateAuthReturnTo', () => {
  it.each([
    ['/workspace', '/workspace'],
    ['/workspace/sales/SO-0001?tab=items', '/workspace/sales/SO-0001?tab=items'],
    ['/workspace/x?magic_token=abc&tab=1', '/workspace/x?tab=1'],
    ['/workspace/x#code=secret', '/workspace/x'],
  ])('keeps safe workspace path %s', (input, expected) => {
    expect(validateAuthReturnTo(input)).toBe(expected)
  })

  it.each([null, '', '/console', '//evil.example/workspace', 'https://evil.example/workspace', '/workspace\\..\\evil', '/workspacex'])(
    'rejects %s',
    (input) => {
      expect(validateAuthReturnTo(input)).toBeNull()
    },
  )
})

describe('authReturnTo', () => {
  it('lands on the workspace home when the sign-in link carries no usable return path', () => {
    for (const input of [null, undefined, '', '/', '/console', '//evil.example/workspace']) expect(authReturnTo(input)).toBe('/workspace')
  })

  it('keeps a safe requested path', () => {
    expect(authReturnTo('/workspace/Sale?tab=1')).toBe('/workspace/Sale?tab=1')
  })
})
