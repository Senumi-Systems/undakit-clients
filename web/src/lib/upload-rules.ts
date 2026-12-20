export interface UploadRules {
  /** Lower-case extensions without the dot, e.g. ["pdf", "jpg", "png"]. */
  extensions: readonly string[]
  /** Human list of the same formats, e.g. "PDF, JPG or PNG". */
  formatsLabel: string
  maxBytes: number
  maxFiles: number
}

const MB = 1024 * 1024

/** Reason a file is refused before it is sent, or null when it may be uploaded. `alreadyAttached` counts files already accepted. */
export function refuseUpload(file: { name: string; size: number }, rules: UploadRules, alreadyAttached: number): string | null {
  const dot = file.name.lastIndexOf('.')
  const extension = dot < 0 ? '' : file.name.slice(dot + 1).toLowerCase()
  if (!rules.extensions.includes(extension)) return `Not allowed. Use ${rules.formatsLabel}.`
  if (file.size > rules.maxBytes) return `Too big: ${formatFileSize(file.size)}. The limit is ${formatFileSize(rules.maxBytes)}.`
  if (alreadyAttached >= rules.maxFiles) return `You can attach up to ${rules.maxFiles} files.`
  return null
}

/** Size as the board shows it: "84 KB", "2.4 MB". */
export function formatFileSize(bytes: number): string {
  return bytes >= MB ? `${(bytes / MB).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
}

/** Scale width and height so the longer side is at most max; never enlarge. */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height))
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}
