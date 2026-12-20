import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, ColorField, Input, Label, SelectField } from '@/components/views/StudioPrimitives'
import { loadRuntimeConfig } from '@/lib/runtime-config'
import { CURRENCY_OPTIONS, updateSiteSettings, useSiteSettings } from '@/lib/site-settings'
import { toast } from '@/components/ui/toast'
import { useEffect, useState } from 'react'
import { useAuthStore } from '@/lib/auth-store'
import { useQuery } from '@tanstack/react-query'
import { fetchTenantExperience, updateTenantExperience } from '@/lib/api/system'
import { buildTenantBranding, contrastRatio, generateTenantPalette } from '@/lib/tenant-palette'
import type { TenantExperience } from '@/types/api'

const PALETTE_PRESETS = [
  ['slate', 'Slate', '#334155'],
  ['teal', 'Teal', '#0f766e'],
  ['navy', 'Navy', '#1e3a5f'],
  ['amber', 'Amber', '#b45309'],
] as const

export default function SettingsPage() {
  const config = loadRuntimeConfig()
  const settings = useSiteSettings()
  const experience = useQuery({ queryKey: ['tenant-experience'], queryFn: fetchTenantExperience, staleTime: 5 * 60_000 })
  const { user } = useAuthStore()
  const canManageSettings = user?.roles.includes('Administrator') ?? false
  const [currency, setCurrency] = useState('KES')
  const [saving, setSaving] = useState(false)
  const [savingExperience, setSavingExperience] = useState(false)
  const [appName, setAppName] = useState('Workspace')
  const [primaryColor, setPrimaryColor] = useState('#334155')
  const [palettePreset, setPalettePreset] = useState('slate')
  const [defaultMode, setDefaultMode] = useState<'light' | 'dark' | 'system'>('light')

  useEffect(() => {
    if (settings.data?.currency) setCurrency(settings.data.currency)
  }, [settings.data?.currency])

  useEffect(() => {
    if (!experience.data) return
    setAppName(experience.data.branding.app_name)
    setPrimaryColor(experience.data.branding.primary_color)
    setPalettePreset(PALETTE_PRESETS.find(([, , color]) => color === experience.data?.branding.primary_color)?.[0] || 'custom')
    setDefaultMode(experience.data.branding.default_mode || 'light')
  }, [experience.data])

  const saveCurrency = async () => {
    setSaving(true)
    try {
      await updateSiteSettings({ currency })
      await settings.refetch()
      toast.show({ message: 'Currency preference saved for this site.' })
    } catch (error) {
      toast.show({ message: error instanceof Error ? error.message : 'Could not save currency preference.' })
    } finally {
      setSaving(false)
    }
  }

  const palette = generateTenantPalette(primaryColor)
  const saveExperience = async () => {
    if (!experience.data || !appName.trim()) return
    setSavingExperience(true)
    try {
      const next: TenantExperience = {
        ...experience.data,
        branding: { ...buildTenantBranding(experience.data.branding, primaryColor), app_name: appName.trim(), default_mode: defaultMode },
      }
      const saved = await updateTenantExperience(next)
      await experience.refetch()
      document.documentElement.style.setProperty('--primary', saved.branding.primary_color)
      toast.show({ message: 'Workspace appearance saved.' })
    } catch (error) {
      toast.show({ message: error instanceof Error ? error.message : 'Could not save workspace appearance.' })
    } finally {
      setSavingExperience(false)
    }
  }

  return (
    <main className="undakit-page-frame undakit-page-frame--full">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Workspace appearance</CardTitle>
            <CardDescription>Set the name and visual defaults people see across the workspace.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(16rem,0.7fr)]">
              <div className="space-y-1.5">
                <Label htmlFor="workspace-name">Workspace name</Label>
                <Input id="workspace-name" value={appName} onChange={(event) => setAppName(event.target.value)} maxLength={80} disabled={!canManageSettings || experience.isLoading || savingExperience} />
                <p className="text-xs text-muted-foreground">Shown in the sidebar, sign-in page, and browser title.</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="workspace-primary">Brand color</Label>
                <div className="flex gap-2">
                  <ColorField id="workspace-primary" value={/^#[0-9a-f]{6}$/i.test(primaryColor) ? primaryColor : '#334155'} onChange={(value) => { setPalettePreset('custom'); setPrimaryColor(value) }} disabled={!canManageSettings || savingExperience} />
                  <Input value={primaryColor} onChange={(event) => { setPalettePreset('custom'); setPrimaryColor(event.target.value) }} aria-label="Brand color hex value" inputMode="text" maxLength={7} disabled={!canManageSettings || savingExperience} className="min-w-0 flex-1 font-mono uppercase" />
                </div>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="workspace-palette">Palette family</Label>
                <SelectField id="workspace-palette" value={palettePreset} onChange={(event) => {
                  const next = PALETTE_PRESETS.find(([key]) => key === event.target.value)
                  setPalettePreset(event.target.value)
                  if (next) setPrimaryColor(next[2])
                }} disabled={!canManageSettings || savingExperience} className="w-full max-w-xs">
                  {PALETTE_PRESETS.map(([key, label]) => <option key={key} value={key}>{label} family</option>)}
                  <option value="custom">Custom brand color</option>
                </SelectField>
                <p className="text-xs text-muted-foreground">Choose a preset or use a custom brand color.</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="workspace-mode">Default appearance</Label>
                <SelectField id="workspace-mode" value={defaultMode} onChange={(event) => setDefaultMode(event.target.value as typeof defaultMode)} disabled={!canManageSettings || savingExperience} className="w-full max-w-xs">
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                  <option value="system">Follow device</option>
                </SelectField>
                <p className="text-xs text-muted-foreground">This sets the starting theme for new browsers; saved personal choices take priority.</p>
              </div>
            </div>
            <div className="rounded-lg border border-border bg-muted/40 p-4" aria-label="Generated palette preview">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">Balanced palette preview</p>
                  <p className="text-xs text-muted-foreground">One accent family, neutral surfaces, and fixed status colors.</p>
                </div>
                <span className="text-xs text-muted-foreground">Text contrast {contrastRatio(palette.primary, palette.primaryForeground).toFixed(1)}:1</span>
              </div>
              <div className="grid grid-cols-5 gap-2">
                {palette.chart.map((color, index) => <div key={color} className="space-y-1"><div className="h-8 rounded border border-black/10" style={{ backgroundColor: color }} /><span className="block truncate text-[10px] text-muted-foreground">{index === 0 ? 'Primary' : index === 1 ? 'Accent' : index === 2 ? 'Neutral' : index === 3 ? 'Success' : 'Warning'}</span></div>)}
              </div>
            </div>
            {!canManageSettings && <p className="text-xs text-muted-foreground" role="status">Only site administrators can change workspace appearance.</p>}
            <Button type="button" size="sm" onClick={() => void saveExperience()} disabled={!canManageSettings || experience.isLoading || savingExperience || !/^#[0-9a-f]{6}$/i.test(primaryColor) || !appName.trim()}>
              {savingExperience ? 'Saving...' : 'Save appearance'}
            </Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Regional defaults</CardTitle>
            <CardDescription>Choose how monetary values are shown across this site.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="site-currency">Currency</Label>
              <SelectField id="site-currency" value={currency} onChange={(event) => setCurrency(event.target.value)} disabled={settings.isLoading || saving || !canManageSettings} className="w-full max-w-xs">
                {CURRENCY_OPTIONS.map(([code, label]) => <option key={code} value={code}>{code} · {label}</option>)}
              </SelectField>
              <p className="text-xs text-muted-foreground">This affects reporting, receipts, dashboards, and other monetary displays. Existing stored amounts are not converted.</p>
              {!canManageSettings && <p className="text-xs text-muted-foreground" role="status">Only site administrators can change regional defaults.</p>}
            </div>
            <Button type="button" size="sm" onClick={() => void saveCurrency()} disabled={!canManageSettings || saving || settings.isLoading || currency === (settings.data?.currency || 'KES')}>
              {saving ? 'Saving...' : 'Save currency'}
            </Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Deployment</CardTitle>
            <CardDescription>Connection details and capabilities provided by Undakit Engine.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5 text-sm">
            <section aria-labelledby="deployment-connection">
              <h3 id="deployment-connection" className="mb-3 font-medium">Connection</h3>
              <div className="space-y-4">
                <SettingRow label="Application" value={config.appName} />
                <SettingRow label="Environment" value={config.environment} />
                <SettingRow label="Build" value={config.buildVersion || 'Not supplied'} mono />
              </div>
            </section>
            <section aria-labelledby="deployment-availability" className="border-t pt-4">
              <h3 id="deployment-availability" className="mb-3 font-medium">Availability</h3>
              <div className="space-y-4">
                <SettingRow label="Offline mode" value={config.offlineMode || 'unsupported'} />
                <SettingRow label="Realtime" value={config.realtimeBaseUrl ? 'Available' : 'Not configured'} />
                <SettingRow label="Capabilities" value={config.capabilities?.length ? `${config.capabilities.length} enabled` : 'Default set'} />
              </div>
            </section>
          </CardContent>
        </Card>
      </div>
    </main>
  )
}

function SettingRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b pb-3 last:border-0 last:pb-0">
      <span className="text-muted-foreground">{label}</span>
      <span className={mono ? 'font-mono text-xs text-right' : 'text-right font-medium'}>{value}</span>
    </div>
  )
}
