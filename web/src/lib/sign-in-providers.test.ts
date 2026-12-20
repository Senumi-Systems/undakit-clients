import { describe, expect, it } from 'vitest'
import { cloudSignInUrl, cloudSignUpUrl, externalSignInLinks, friendlyAuthError, hasLocalProvider } from './sign-in-providers'

const engineDefaults = [
  { name: 'password', label: 'Email & Password', status: 'supported' },
  { name: 'magic_link', label: 'Magic Link', status: 'supported' },
  { name: 'oidc', label: 'OpenID Connect', status: 'planned' },
]

describe('externalSignInLinks', () => {
  it('offers Undakit Cloud only when the deployment configures its web address', () => {
    expect(externalSignInLinks(engineDefaults, { returnTo: '/workspace' })).toEqual([])
    expect(externalSignInLinks(engineDefaults, { cloudWebBaseUrl: 'https://cloud.undakit.app/', returnTo: '/workspace/sales' })).toEqual([
      { id: 'undakit_cloud', label: 'Log in with Undakit Cloud', href: 'https://cloud.undakit.app/login?return_to=%2Fworkspace%2Fsales' },
    ])
  })

  it('ignores planned providers and providers without a start URL', () => {
    const providers = [...engineDefaults, { name: 'google', label: 'Google', status: 'supported' }]
    expect(externalSignInLinks(providers, { returnTo: '/workspace' })).toEqual([])
  })

  it('adds supported federated providers that publish a start URL', () => {
    const providers = [
      ...engineDefaults,
      { name: 'google', label: 'Google', status: 'supported', start_url: '/api/auth/oidc/google/start' },
      { name: 'entra', label: 'Microsoft', status: 'planned', start_url: '/api/auth/oidc/entra/start' },
    ]
    expect(externalSignInLinks(providers, { returnTo: '/workspace' })).toEqual([
      { id: 'google', label: 'Log in with Google', href: '/api/auth/oidc/google/start?return_to=%2Fworkspace' },
    ])
  })

  it('rejects non-http start URLs', () => {
    const providers = [{ name: 'evil', label: 'Evil', status: 'supported', start_url: 'javascript:alert(1)' }]
    expect(externalSignInLinks(providers, { returnTo: '/workspace' })).toEqual([])
  })
})

describe('cloud URLs', () => {
  it('requires an absolute http(s) base', () => {
    expect(cloudSignInUrl('cloud.undakit.app', '/workspace')).toBeNull()
    expect(cloudSignInUrl('   ', '/workspace')).toBeNull()
    expect(cloudSignUpUrl('https://cloud.undakit.app//')).toBe('https://cloud.undakit.app/signup')
    expect(cloudSignUpUrl(undefined)).toBeNull()
  })
})

describe('hasLocalProvider', () => {
  it('treats providers without status as supported for older Engines', () => {
    expect(hasLocalProvider([{ name: 'password', label: 'Password' }], 'password')).toBe(true)
    expect(hasLocalProvider([{ name: 'magic_link', label: 'Magic', status: 'planned' }], 'magic_link')).toBe(false)
  })
})

describe('friendlyAuthError', () => {
  it('explains network failures and keeps server messages', () => {
    expect(friendlyAuthError('Failed to fetch')).toMatch(/couldn’t connect/)
    expect(friendlyAuthError('Invalid email or password')).toBe('Invalid email or password')
    expect(friendlyAuthError(null)).toBe('')
  })
})
