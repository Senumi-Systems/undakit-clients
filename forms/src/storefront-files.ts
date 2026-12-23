export type StorefrontImageFile = { path: string; key: string; filename: string; mime_type: string; size: number }

const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp'])
const maxImageBytes = 8 * 1024 * 1024

function tenantPrefix(): string {
  const match = location.pathname.match(/^\/s\/([^/]+)/)
  return match ? `/s/${match[1]}` : ''
}

export function storefrontImageUrl(value: string): string | undefined {
  if (/^(https?:)?\/\//i.test(value)) {
    try {
      const url = new URL(value, location.origin)
      return url.origin === location.origin && /\/api\/v1\/public\/files\//.test(url.pathname) ? `${url.pathname}${url.search}` : undefined
    } catch { return undefined }
  }
  if (/^(\/s\/[^/]+)?\/api\/v1\/public\/files\//.test(value)) return value
  const key = value.replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/')
  return `${tenantPrefix()}/api/v1/public/files/${key}`
}

export async function uploadStorefrontImage(file: File): Promise<StorefrontImageFile> {
  if (!allowedTypes.has(file.type)) throw new Error('Choose a JPEG, PNG, or WebP image.')
  if (file.size > maxImageBytes) throw new Error('Choose an image smaller than 8 MB.')

  const form = new FormData()
  form.append('file', file)
  form.append('fieldtype', 'Attach Image')
  form.append('accept', 'image/jpeg,image/png,image/webp')
  const csrf = document.cookie.match(/(?:^|;\s*)undakit_csrf=([^;]*)/)?.[1]
  const response = await fetch(`${tenantPrefix()}/api/v1/upload`, {
    method: 'POST',
    credentials: 'include',
    headers: csrf ? { 'X-Undakit-CSRF-Token': decodeURIComponent(csrf) } : {},
    body: form,
  })
  const payload = await response.json().catch(() => ({})) as { data?: StorefrontImageFile; error?: string | { message?: string } }
  if (!response.ok || !payload.data?.path) {
    throw new Error(typeof payload.error === 'string' ? payload.error : payload.error?.message || 'Image upload failed. Please retry.')
  }
  return payload.data
}
