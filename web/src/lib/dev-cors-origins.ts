// Allowed browser origins for the dev/preview server's credentialed CORS
// responses. The Cloud portal calls the tenant handoff exchange from its own
// origin, and that port differs between local setups.
export const DEFAULT_DEV_CLOUD_ORIGINS: readonly string[] = [
  'http://localhost:8081',
  'http://127.0.0.1:8081',
  'http://localhost:5174',
  'http://127.0.0.1:5174',
  'http://localhost:5176',
  'http://127.0.0.1:5176',
]

// Returns the defaults plus the origins listed in `extra` (comma-separated,
// typically UNDAKIT_DEV_CLOUD_ORIGINS). Only exact http(s) origins are accepted:
// wildcards, other schemes, paths, credentials and unparsable entries are
// dropped, and duplicates are removed (defaults first).
export function devCloudOrigins(extra?: string): string[] {
  const origins = [...DEFAULT_DEV_CLOUD_ORIGINS]
  for (const raw of (extra ?? '').split(',')) {
    const entry = raw.trim()
    if (!entry || entry.includes('*')) continue
    let url: URL
    try {
      url = new URL(entry)
    } catch {
      continue
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') continue
    if (url.username || url.password || url.search || url.hash) continue
    if (url.pathname !== '/') continue
    if (!origins.includes(url.origin)) origins.push(url.origin)
  }
  return origins
}
