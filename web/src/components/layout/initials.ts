/** Display name for the signed-in person: full name, else name, else the email local part. Initials come from the Avatar. */
export function userDisplayName(user?: { full_name?: string | null; name?: string | null; email?: string | null } | null): string {
  return user?.full_name?.trim() || user?.name?.trim() || (user?.email ?? '').split('@')[0] || ''
}
