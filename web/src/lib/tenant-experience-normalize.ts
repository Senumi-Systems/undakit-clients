import type { TenantExperience } from '@/types/api'

export const fallbackExperience: TenantExperience = {
  branding: {
    app_name: 'Workspace',
    short_name: 'Workspace',
    primary_color: '#334155',
    accent_color: '#0f766e',
    font_family: 'Geist',
    default_mode: 'light',
  },
  copy: {
    login_title: 'Sign in to your workspace',
    login_description: 'Access your records, workflows, and reports.',
    login_help: 'Use your organization account to continue.',
    workspace_loading: 'Preparing your workspace',
    empty_records: 'No records found.',
    support_label: 'Contact your administrator',
  },
}

function stringFields(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1] !== ''))
}

// Branding is cosmetic: an unexpected response shape must never take the app
// (including sign-in) down, so unknown or missing values fall back.
export function normalizeTenantExperience(raw: unknown): TenantExperience {
  const record = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {}
  const branding = stringFields('branding' in record ? record.branding : record)
  const copy = stringFields(record.copy)
  const mode = branding.default_mode
  return {
    branding: {
      ...fallbackExperience.branding,
      ...branding,
      default_mode: mode === 'dark' || mode === 'system' || mode === 'light' ? mode : fallbackExperience.branding.default_mode,
    } as TenantExperience['branding'],
    copy: { ...fallbackExperience.copy, ...copy } as TenantExperience['copy'],
  }
}
