import type { AuthProvider } from '@/types/api'

export interface ExternalSignInLink {
  id: string
  label: string
  href: string
}

const LOCAL_PROVIDERS = new Set(['password', 'magic_link'])

/** A provider is offered only when the Engine reports it as supported; older Engines omit status. */
export function isProviderEnabled(provider: AuthProvider): boolean {
  return !provider.status || provider.status === 'supported'
}

export function hasLocalProvider(providers: AuthProvider[], name: 'password' | 'magic_link'): boolean {
  return providers.some((provider) => provider.name === name && isProviderEnabled(provider))
}

export function cloudSignInUrl(cloudWebBaseUrl: string | undefined, returnTo: string): string | null {
  const base = cloudWebBaseUrl?.trim().replace(/\/+$/, '')
  if (!base || !/^https?:\/\//i.test(base)) return null
  return `${base}/login?return_to=${encodeURIComponent(returnTo)}`
}

export function cloudSignUpUrl(cloudWebBaseUrl: string | undefined): string | null {
  const base = cloudWebBaseUrl?.trim().replace(/\/+$/, '')
  if (!base || !/^https?:\/\//i.test(base)) return null
  return `${base}/signup`
}

/**
 * Builds the secondary sign-in links shown under the local form. Undakit Cloud
 * comes from deployment config because Engine discovery does not advertise it
 * yet; federated providers come from discovery once the Engine supplies a
 * start URL for them.
 */
export function externalSignInLinks(
  providers: AuthProvider[],
  options: { cloudWebBaseUrl?: string; returnTo: string },
): ExternalSignInLink[] {
  const links: ExternalSignInLink[] = []
  const cloud = cloudSignInUrl(options.cloudWebBaseUrl, options.returnTo)
  if (cloud) links.push({ id: 'undakit_cloud', label: 'Log in with Undakit Cloud', href: cloud })
  for (const provider of providers) {
    if (LOCAL_PROVIDERS.has(provider.name) || !isProviderEnabled(provider) || !provider.start_url) continue
    const href = withReturnTo(provider.start_url, options.returnTo)
    if (href) links.push({ id: provider.name, label: `Log in with ${provider.label}`, href })
  }
  return links
}

function withReturnTo(startUrl: string, returnTo: string): string | null {
  try {
    const url = new URL(startUrl, 'https://undakit.invalid')
    if (url.origin === 'https://undakit.invalid') {
      if (!startUrl.startsWith('/')) return null
      url.searchParams.set('return_to', returnTo)
      return `${url.pathname}${url.search}`
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    url.searchParams.set('return_to', returnTo)
    return url.toString()
  } catch {
    return null
  }
}

export function friendlyAuthError(message: string | null | undefined): string {
  if (!message) return ''
  if (message === 'Failed to fetch' || /networkerror|load failed/i.test(message)) {
    return 'We couldn’t connect to your workspace. Check your connection and try again.'
  }
  return message
}
