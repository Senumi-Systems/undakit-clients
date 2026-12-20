const SENSITIVE_PARAMS = ['conversation_id', 'resume_token', 'handoff_token', 'onboarding_token', 'selector_token', 'magic_token', 'token', 'tenant_id', 'site_id', 'external_contact_id']

/** Returns a same-app workspace path safe to redirect to after sign-in, or null. */
export function validateAuthReturnTo(value: string | null | undefined): string | null {
  if (!value || (value !== '/workspace' && !value.startsWith('/workspace/')) || value.startsWith('//') || value.includes('\\')) return null
  try {
    const parsed = new URL(value, 'https://undakit.invalid')
    if (parsed.origin !== 'https://undakit.invalid' || (parsed.pathname !== '/workspace' && !parsed.pathname.startsWith('/workspace/'))) return null
    for (const key of SENSITIVE_PARAMS) parsed.searchParams.delete(key)
    const hash = parsed.hash.includes('token=') || parsed.hash.includes('code=') ? '' : parsed.hash
    return `${parsed.pathname}${parsed.search}${hash}`
  } catch {
    return null
  }
}

/** Where sign-in lands when the link names no safe path: the workspace home. */
export function authReturnTo(value: string | null | undefined): string {
  return validateAuthReturnTo(value) || '/workspace'
}
