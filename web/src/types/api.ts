export interface ApiResponse<T = any> {
  data: T
  meta?: {
    config_version?: number
    doctype?: string
    total?: number
    capabilities_version?: string
  }
}

export interface ApiError {
  code?: string
  type?: string
  message: string
  field?: string
  details?: Record<string, unknown>
}

export interface ApiErrorResponse {
  error: ApiError | string | { errors: ApiError[] }
}

export interface AuthProvider {
  name: string
  label: string
  status?: string
  description?: string
  start_url?: string
}

export interface CurrentUser {
  name: string
  email: string
  full_name: string
  roles: string[]
}

export interface TenantBranding {
  app_name: string
  short_name?: string
  logo_url?: string
  logo_dark_url?: string
  favicon_url?: string
  primary_color: string
  accent_color?: string
  font_family?: string
  heading_font?: string
  default_mode?: 'light' | 'dark' | 'system'
}

export interface ExperienceCopy {
  login_title: string
  login_description: string
  login_help: string
  workspace_loading: string
  empty_records: string
  support_label: string
}

export interface TenantExperience {
  branding: TenantBranding
  copy: ExperienceCopy
}

export interface LoginRequest {
  email: string
  password: string
}

export interface MagicLinkRequest {
  email: string
}

export interface MagicLinkVerifyRequest {
  token: string
}



export interface NavigationConfig {
  modules: ModuleGroup[]
  views?: ViewNavItem[]
  has_configuration?: boolean
  branding: Branding
  user: UserInfo
  admin_capabilities: string[]
  capabilities_version?: string
  supported_capabilities?: string[]
  /** False when the caller's role has no Insights access: every metrics, Explore and dashboard call answers 403. Absent from older Engines, which mean true. */
  insights?: boolean
}

export interface ModuleGroup {
  module: string
  label: string
  /** Stable admin-defined sidebar position. Unset modules fall back to label order. */
  order?: number
  /** Required by new site contracts; older sites render the neutral module icon. */
  icon?: string
  description?: string
  doctypes: DocTypeNavItem[]
}

export interface DocTypeNavItem {
  name: string
  resource_name: string
  label: string
  icon?: string
  is_child: boolean
  /** Optional module-hub section; older site configs are grouped by field type. */
  section?: 'Transactions' | 'Masters' | 'Setup' | string
  sort_order?: number
  show_in_sidebar?: boolean
  is_setup?: boolean
}

export interface ViewNavItem {
  name: string
  label: string
  route: string
  type: string
  module: string
  icon?: string
}

export interface Branding {
  app_name: string
  primary_color: string
}

export interface UserInfo {
  name: string
  full_name: string
  email: string
  roles: string[]
}

export interface ListParams {
  limit?: number
  offset?: number
  order_by?: string
  filters?: string
  fields?: string[]
  search?: string
}

export interface ListResponse<T = any> {
  data: T[]
  meta: {
    doctype: string
    total: number
    next_cursor?: string | null
    has_more?: boolean
  }
}

export interface RealtimeConnectionState {
  state: 'connecting' | 'connected' | 'degraded' | 'reconnecting' | 'offline' | 'unauthorized' | 'closed'
  detail?: string
  last_seen_at?: string
}

export interface CapabilitySnapshot {
  version: string
  capabilities: string[]
  offline?: {
    enabled: boolean
    mode?: 'unsupported' | 'read_only' | 'queue_writes' | 'full_slice'
  }
  frontend_runtime?: string
}

export interface ConsoleSite {
  name: string
  domains: string[]
  file_storage?: string
  storage_bucket?: string
  doctypes: number
  status: string
}
