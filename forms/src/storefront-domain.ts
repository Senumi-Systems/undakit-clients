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

/** Stable, unique slug shared by storefront links and server-rendered product routes. */
export function storefrontProductSlug(productID: string, merchantSlug?: string, productName?: string): string {
  const readable = (merchantSlug || productName || 'product')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72)
  const stableID = productID.trim()
  return `${readable || 'product'}--${stableID}`
}

export function storefrontProductPath(productID: string, merchantSlug?: string, productName?: string): string {
  return `/products/${encodeURIComponent(storefrontProductSlug(productID, merchantSlug, productName))}`
}
