import type { ApiError } from '@/types/api'

const DEFAULT_MESSAGE = 'The server returned an error.'
const FIX_FIELDS = 'Please fix the highlighted fields and try again.'
const SIGN_IN = 'Please sign in to continue.'
const NO_PERMISSION = 'You do not have permission to perform this action.'
const NOT_FOUND = 'The requested item was not found.'
const CONFLICT = 'This change conflicts with a newer version.'

const ERROR_MESSAGES: Record<string, string> = {
  'auth.authentication_required': SIGN_IN,
  'auth.invalid_credentials': 'The email or password is incorrect.',
  'auth.session_invalid': 'Your session expired. Please sign in again.',
  'site_access_denied': 'This site is not available on the current tenant address. Open the site-specific workspace URL and sign in again.',
  'auth.site_access_denied': 'This site is not available on the current tenant address. Open the site-specific workspace URL and sign in again.',
  'auth.forbidden': 'You do not have permission to view this area.',
  'csrf.token_required': 'Your session needs a refresh. Reload the page and try again.',
  'csrf.token_mismatch': 'Your session needs a refresh. Reload the page and try again.',
  'doctype.already_exists': 'A record with that name already exists.',
  'resource.doctype_not_found': 'The selected record type was not found.',
  'resource.document_not_found': 'The record could not be found.',
  'validation.failed': FIX_FIELDS,
  'validation.invalid_json': 'The submitted data could not be read.',
  'validation.required_field': 'Please complete the required fields.',
  'validation.invalid_child_table': 'One of the nested rows is invalid.',
  'kernel.kernel.code_permission_denied': NO_PERMISSION,
  'kernel.kernel.code_unauthenticated': SIGN_IN,
  'kernel.kernel.code_validation_failed': FIX_FIELDS,
  'kernel.kernel.code_not_found': NOT_FOUND,
  'kernel.kernel.code_conflict': CONFLICT,
  'kernel.VALIDATION_FAILED': FIX_FIELDS,
  'kernel.PERMISSION_DENIED': NO_PERMISSION,
  'kernel.UNAUTHENTICATED': SIGN_IN,
  'kernel.NOT_FOUND': NOT_FOUND,
  'kernel.CONFLICT': CONFLICT,
}

function normalizeCode(error: Partial<ApiError> & { code?: string; type?: string }): string {
  return (error.code || error.type || 'error').trim()
}

export function getApiErrorCode(error: Partial<ApiError> & { code?: string; type?: string }): string {
  return normalizeCode(error)
}

export function getApiErrorMessage(error: Partial<ApiError> & { code?: string; type?: string; message?: string }): string {
  const code = normalizeCode(error)
  return ERROR_MESSAGES[code] || error.message || DEFAULT_MESSAGE
}

export function mapApiErrorMessage(code: string, fallback?: string): string {
  return ERROR_MESSAGES[code] || fallback || DEFAULT_MESSAGE
}

export function getHttpErrorMessage(status: number): string {
  if (status === 401) return 'Your session has expired. Sign in again.'
  if (status === 403) return 'You don’t have permission to do that.'
  if (status === 404) return 'We couldn’t find that item. Refresh the page and try again.'
  if (status === 429) return 'Too many requests. Wait a moment, then try again.'
  if (status >= 500) return 'The service is temporarily unavailable. Please try again in a moment.'
  return 'We couldn’t complete that action. Check the details and try again.'
}
