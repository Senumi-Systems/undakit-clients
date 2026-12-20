import { describe, expect, it } from 'vitest'
import { fallbackExperience, normalizeTenantExperience } from './tenant-experience-normalize'

describe('tenant branding normalization', () => {
  it('accepts the documented {branding, copy} shape', () => {
    const value = normalizeTenantExperience({ branding: { app_name: 'Duka', primary_color: '#0f766e', default_mode: 'dark' }, copy: { login_title: 'Karibu' } })
    expect(value.branding).toMatchObject({ app_name: 'Duka', primary_color: '#0f766e', default_mode: 'dark', font_family: 'Geist' })
    expect(value.copy.login_title).toBe('Karibu')
    expect(value.copy.support_label).toBe(fallbackExperience.copy.support_label)
  })

  it('accepts a flat branding object and ignores malformed values', () => {
    const value = normalizeTenantExperience({ app_name: 'Duka', primary_color: 7, default_mode: 'neon' })
    expect(value.branding).toMatchObject({ app_name: 'Duka', primary_color: fallbackExperience.branding.primary_color, default_mode: 'light' })
  })

  it('falls back entirely for unusable responses', () => {
    expect(normalizeTenantExperience(null)).toEqual(fallbackExperience)
    expect(normalizeTenantExperience('oops')).toEqual(fallbackExperience)
    expect(normalizeTenantExperience([1, 2])).toEqual(fallbackExperience)
  })
})
