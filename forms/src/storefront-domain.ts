const reservedLabels = new Set(['app', 'api', 'admin', 'auth', 'cdn', 'dashboard', 'help', 'status', 'www'])
const storefrontDomains = ['mradiafrica.com', 'hoja.app']

/** Return a valid storefront label from a supported custom hostname. */
export function storefrontSlugFromHostname(hostname: string): string {
  const host = hostname.toLowerCase().replace(/:\d+$/, '')
  for (const domain of storefrontDomains) {
    const suffix = `.${domain}`
    if (!host.endsWith(suffix)) continue
    const slug = host.slice(0, -suffix.length)
    if (/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(slug) && !reservedLabels.has(slug)) return slug
  }
  return ''
}
