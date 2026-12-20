import { sitePath } from '@/lib/basepath'

export interface UploadedFile {
  path: string
  filename: string
  key: string
  mime_type: string
  size: number
  checksum?: string
}

export async function uploadFile(file: File, fieldtype: string, accept?: string): Promise<UploadedFile> {
  const formData = new FormData()
  formData.append('file', file)
  if (fieldtype) formData.append('fieldtype', fieldtype)
  if (accept) formData.append('accept', accept)

  // Use fetch directly since the api client always sends JSON.
  const url = new URL(sitePath('/api/v1/upload'), window.location.origin)
  const csrfMatch = document.cookie.match(/(?:^|;\s*)undakit_csrf=([^;]*)/)
  const csrf = csrfMatch ? decodeURIComponent(csrfMatch[1]) : ''

  const response = await fetch(url.toString(), {
    method: 'POST',
    credentials: 'same-origin',
    headers: csrf ? { 'X-Undakit-CSRF-Token': csrf } : {},
    body: formData,
  })

  if (!response.ok) {
    const err = await response.json().catch(() => ({ error: { message: 'Upload failed' } }))
    const message = typeof err.error === 'string' ? err.error : err.error?.message || 'Upload failed'
    throw new Error(message)
  }

  const json = await response.json()
  return json.data as UploadedFile
}

// Builds a same-origin URL for serving a stored attachment key. The file endpoint is
// site-scoped, so on path-routed tenants (/s/:site) it carries the site prefix; host
// routing has none.
export function fileUrl(path: string): string {
  const encoded = path.split('/').map((segment) => encodeURIComponent(segment)).join('/')
  return sitePath(`/api/files/${encoded}`)
}

/** Source URL for a stored attachment value (an image tile, an Attach field, a preview). Absolute URLs
 * and rooted paths outside the API are used as is; a rooted `/api/` path (what the Engine stores for
 * some attachments) and a bare stored key both gain the tenant prefix exactly once. */
export function attachmentUrl(value: string): string {
  const stored = value.trim()
  if (!stored || /^([a-z][a-z0-9+.-]*:|\/\/)/i.test(stored)) return stored
  if (stored.startsWith('/')) return stored.startsWith('/api/') ? sitePath(stored) : stored
  const suffixAt = stored.search(/[?#]/)
  const key = suffixAt < 0 ? stored : stored.slice(0, suffixAt)
  return fileUrl(key) + (suffixAt < 0 ? '' : stored.slice(suffixAt))
}

/** Upload with byte progress (fraction 0 to 1). Same request and errors as uploadFile; aborts through signal. */
export function uploadFileWithProgress(
  file: File,
  fieldtype: string,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
  accept?: string,
): Promise<UploadedFile> {
  const formData = new FormData()
  formData.append('file', file)
  if (fieldtype) formData.append('fieldtype', fieldtype)
  if (accept) formData.append('accept', accept)
  const url = new URL(sitePath('/api/v1/upload'), window.location.origin)
  const csrfMatch = document.cookie.match(/(?:^|;\s*)undakit_csrf=([^;]*)/)
  const csrf = csrfMatch ? decodeURIComponent(csrfMatch[1]) : ''

  return new Promise<UploadedFile>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', url.toString())
    xhr.withCredentials = true
    if (csrf) xhr.setRequestHeader('X-Undakit-CSRF-Token', csrf)
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress(event.loaded / event.total)
    }
    xhr.onerror = () => reject(new Error('Connection dropped during upload.'))
    xhr.onabort = () => reject(new DOMException('Upload cancelled', 'AbortError'))
    xhr.onload = () => {
      let json: { data?: UploadedFile; error?: string | { message?: string } } = {}
      try {
        json = JSON.parse(xhr.responseText)
      } catch {
        // Non-JSON error bodies fall through to the generic message below.
      }
      if (xhr.status >= 200 && xhr.status < 300 && json.data) {
        onProgress(1)
        resolve(json.data)
        return
      }
      const message = typeof json.error === 'string' ? json.error : json.error?.message
      reject(new Error(message || 'Upload failed'))
    }
    signal?.addEventListener('abort', () => xhr.abort(), { once: true })
    xhr.send(formData)
  })
}
