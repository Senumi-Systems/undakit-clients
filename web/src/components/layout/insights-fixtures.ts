import type { ApplicationCatalog } from '@/generated/engine-v2'
import type { NavigationConfig } from '@/types/api'

export const catalogWith = (queries: unknown[]) => ({ revision: 1, modules: [], published_queries: queries, schemas: [] }) as unknown as ApplicationCatalog

export const SELL_VIEW = { name: 'sell', label: 'Sell', route: '/sell', type: 'register', module: 'POS' }

export const navigationFor = (admin: string[], over: Partial<NavigationConfig> = {}): NavigationConfig => ({
  modules: [{ module: 'POS', label: 'POS', doctypes: ['Register', 'Sale'].map((name) => ({ name, resource_name: name.toLowerCase(), label: name, is_child: false })) }],
  views: [SELL_VIEW], has_configuration: true, branding: { app_name: 'Shop', primary_color: '#000' },
  user: { name: 'u', full_name: 'Una User', email: 'u@x', roles: [] }, admin_capabilities: admin, ...over,
})
