import type { UserDirectoryEntry } from '@/lib/api/system'

/** How a person is shown: their full name, else their email; undefined when unknown. */
export function userDisplayName(entry: Pick<UserDirectoryEntry, 'full_name' | 'email'> | undefined): string | undefined {
  const fullName = entry?.full_name.trim()
  if (fullName) return fullName
  const email = entry?.email.trim()
  return email || undefined
}
