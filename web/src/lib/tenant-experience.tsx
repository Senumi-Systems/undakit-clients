import { createContext, useContext, useEffect, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fetchTenantExperience } from './api/system'
import { sitePath } from './basepath'
import { generateTenantPalette, readableForeground, readablePrimaryText } from './tenant-palette'
import { useUIStore } from './ui-store'
import type { TenantExperience } from '@/types/api'
import { fallbackExperience } from './tenant-experience-normalize'

const TenantExperienceContext = createContext<TenantExperience>(fallbackExperience)

export function useTenantExperience(): TenantExperience {
  return useContext(TenantExperienceContext)
}

function applyTenantExperience(experience: TenantExperience) {
  const root = document.documentElement
  const branding = experience.branding
  const palette = generateTenantPalette(branding.primary_color || fallbackExperience.branding.primary_color)
  const primary = branding.primary_color || palette.primary
  const accent = branding.accent_color || palette.accent
  root.style.setProperty('--primary', primary)
  root.style.setProperty('--primary-foreground', readableForeground(primary))
  // The primary is a fill; text that uses it needs a per-theme readable variant.
  root.style.setProperty('--primary-text-light', readablePrimaryText(primary, 'light'))
  root.style.setProperty('--primary-text-dark', readablePrimaryText(primary, 'dark'))
  root.style.setProperty('--ring', primary)
  root.style.setProperty('--accent', accent)
  root.style.setProperty('--accent-foreground', readableForeground(accent))
  root.style.setProperty('--sidebar-primary', primary)
  root.style.setProperty('--sidebar-primary-foreground', readableForeground(primary))
  root.style.setProperty('--sidebar-ring', primary)
  palette.chart.forEach((color, index) => {
    root.style.setProperty(`--chart-${index + 1}`, color)
    root.style.setProperty(`--undakit-chart-${index + 1}`, color)
  })
  if (branding.font_family) root.style.setProperty('--font-sans', `'${branding.font_family}', sans-serif`)
  if (branding.heading_font) root.style.setProperty('--font-heading', `'${branding.heading_font}', sans-serif`)
  root.dataset.tenantApp = branding.app_name
  document.title = branding.app_name
  if (branding.favicon_url) {
    const favicon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
    if (favicon) favicon.href = tenantAssetUrl(branding.favicon_url) || branding.favicon_url
  }
  let hasStoredTheme = false
  try { hasStoredTheme = localStorage.getItem('undakit-theme') !== null } catch { /* Use tenant defaults when storage is blocked. */ }
  if (!hasStoredTheme) {
    const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
    const useDark = branding.default_mode === 'dark' || (branding.default_mode === 'system' && prefersDark)
    root.classList.toggle('dark', useDark)
    useUIStore.getState().setTheme(useDark ? 'dark' : 'light')
  }
}

export function tenantAssetUrl(url: string | undefined): string | undefined {
  if (!url) return undefined
  return /^https:\/\//.test(url) ? url : sitePath(url)
}

export function TenantExperienceProvider({ children }: { children: ReactNode }) {
  const experience = useQuery({
    queryKey: ['tenant-experience'],
    queryFn: fetchTenantExperience,
    staleTime: 5 * 60_000,
    retry: 1,
  })
  const resolved = experience.data || fallbackExperience

  useEffect(() => {
    applyTenantExperience(resolved)
  }, [resolved])

  return <TenantExperienceContext.Provider value={resolved}>{children}</TenantExperienceContext.Provider>
}
