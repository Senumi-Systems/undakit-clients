import storefrontCheckoutWorkflow from '../workflows/storefront-checkout-payment.json'

export type QuestionKind = 'short_text' | 'long_text' | 'email' | 'phone' | 'single_choice' | 'multi_choice' | 'rating' | 'nps'
export type QuestionCondition = { field: string; equals: string | number }
export type Question = { id: string; field: string; label: string; kind: QuestionKind; required: boolean; options?: string[]; visible_if?: QuestionCondition; url_prefill?: boolean }
export type FormDefinition = { name: string; route: string; label: string; source_doctype: string; type: string; layout: string; components: Array<{ id: string; type: 'public_form'; source_doctype: string; bindings: Record<string,string> }>; public_access: { enabled: boolean; allow_mutations: boolean; components: string[] } }
export type FormSummary = { name: string; label: string; route: string; source_doctype: string; questions: Question[]; draftVersion?: string; active?: boolean; acceptingResponses?: boolean }
export type FormResponse = { id: string; form: string; route: string; form_version: string; created_at: string; answers: Record<string, unknown>; url_context?: Record<string, string> }
export type ResponsePage = { data: FormResponse[]; meta: { total: number } }
export type WorkspaceUser = { name: string; email: string; full_name?: string; roles?: string[] }
export type PaymentIntent = {
  id: string
  provider: string
  state: 'created' | 'submitting' | 'pending' | 'unknown' | 'confirmed' | 'failed' | 'cancelled' | 'expired' | string
  amount: string
  currency: string
  contact?: string
  source_doctype: string
  source_id?: string
  payment_method_id?: string
  provider_reference?: string
  failure_reason?: string
}
export const RESPONSE_DOCTYPE = 'Form Response'

export type LifecycleScriptDefinition = { name: string; script_type: 'doc_event'; doctype: string; event: 'before_insert' | 'after_save'; priority: number; timeout_ms: number; script: string }

export class EngineError extends Error {
  constructor(message: string, readonly status: number) { super(message); this.name = 'EngineError' }
}

function csrf(): string {
  const item = document.cookie.split('; ').find((value) => value.startsWith('undakit_csrf='))
  return item ? decodeURIComponent(item.slice('undakit_csrf='.length)) : ''
}

const devStorefrontSitesKey = 'hoja-dev-storefront-sites-v1'
let activeDevStorefrontSlug = ''
let resolvedStorefrontTenantPrefix = ''
let resolvedStorefrontSlug = ''

export function sitePrefix(): string {
  const match = location.pathname.match(/^\/s\/([^/]+)/)
  if (match) return `/s/${match[1]}`
  if (resolvedStorefrontTenantPrefix) return resolvedStorefrontTenantPrefix
  if (import.meta.env.DEV && activeDevStorefrontSlug) {
    try {
      const sites = JSON.parse(localStorage.getItem(devStorefrontSitesKey) || '{}') as Record<string, string>
      return sites[activeDevStorefrontSlug] || ''
    } catch { return '' }
  }
  return ''
}

/** Scope API calls from a short storefront hostname to its resolved tenant. */
export function setResolvedStorefrontTenant(tenantId: string): void {
  const id = tenantId.trim()
  resolvedStorefrontTenantPrefix = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/.test(id) ? `/s/${encodeURIComponent(id)}` : ''
}

/** Store the Cloud-resolved public slug before mounting a custom-domain storefront. */
export function setResolvedStorefrontSlug(slug: string): void {
  resolvedStorefrontSlug = /^[a-z0-9][a-z0-9-]{0,62}$/.test(slug.trim().toLowerCase()) ? slug.trim().toLowerCase() : ''
}

export function getResolvedStorefrontSlug(): string {
  return resolvedStorefrontSlug
}

export function currentTenantID(): string {
  const match = sitePrefix().match(/^\/s\/([^/]+)/)
  if (!match) return ''
  try { return decodeURIComponent(match[1]) } catch { return '' }
}

/** Tenant path for local storefront links, including unscoped dev workspaces
 * where Engine has already selected the tenant through its site cookie. */
export function storefrontTenantPrefix(): string {
  const prefix = sitePrefix()
  if (prefix || !import.meta.env.DEV) return prefix
  const cookie = document.cookie.split('; ').find((value) => value.startsWith('undakit_site='))
  if (!cookie) return ''
  const site = cookie.slice('undakit_site='.length)
  try { return `/s/${encodeURIComponent(decodeURIComponent(site))}` } catch { return '' }
}

export function rememberDevStorefrontTenant(slug: string): void {
  if (!import.meta.env.DEV || !slug || !sitePrefix()) return
  try {
    const sites = JSON.parse(localStorage.getItem(devStorefrontSitesKey) || '{}') as Record<string, string>
    sites[slug] = sitePrefix()
    localStorage.setItem(devStorefrontSitesKey, JSON.stringify(sites))
  } catch { /* Local tenant shortcuts are optional; normal tenant paths remain available. */ }
}

export function useDevStorefrontTenant(slug: string): boolean {
  if (!import.meta.env.DEV || !slug) return false
  try {
    const sites = JSON.parse(localStorage.getItem(devStorefrontSitesKey) || '{}') as Record<string, string>
    if (!sites[slug]) return false
    activeDevStorefrontSlug = slug
    return true
  } catch { return false }
}

let responseTypePromise: Promise<void> | null = null

function sitePath(path: string): string {
  const prefix = sitePrefix()
  return `${prefix}${path.startsWith('/') ? path : `/${path}`}`
}

async function requestEnvelope<T>(path: string, init?: RequestInit): Promise<{ data?: T; meta?: { total?: number }; error?: { message?: string } }> {
  const headers = new Headers(init?.headers)
  headers.set('Accept', 'application/json')
  if (init?.body) headers.set('Content-Type', 'application/json')
  const token = csrf()
  if (token && init?.method && init.method !== 'GET') headers.set('X-Undakit-CSRF-Token', token)
  const response = await fetch(sitePath(path), { ...init, headers, credentials: 'include' })
  const payload = await response.json().catch(() => ({})) as { data?: T; meta?: { total?: number }; error?: { message?: string } }
  if (!response.ok) throw new EngineError(response.status === 401 || response.status === 403 ? `Sign in to the workspace to manage forms (HTTP ${response.status}).` : payload.error?.message || `Engine request failed (${response.status})`, response.status)
  return payload
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const payload = await requestEnvelope<T>(path, init)
  return (payload.data ?? payload) as T
}

export const engine = {
  async requestPayment(input: { amount: string; currency: string; contact: string; source_doctype: string; source_id: string; payment_method_id: string; purpose?: string }, idempotencyKey: string): Promise<PaymentIntent> {
    return request('/api/v1/payments', { method: 'POST', headers: { 'Idempotency-Key': idempotencyKey }, body: JSON.stringify({ provider: 'daraja', ...input }) })
  },
  async getPayment(id: string): Promise<PaymentIntent> {
    return request(`/api/v1/payments/${encodeURIComponent(id)}`)
  },
  async currentUser(): Promise<WorkspaceUser> { return request('/api/auth/me') },
  async logout(): Promise<void> { await request('/api/auth/logout', { method: 'POST', body: '{}' }) },
  async listForms(): Promise<FormSummary[]> {
    const payload = await request<unknown>('/api/v1/system/views')
    const views = Array.isArray(payload) ? payload as Array<Partial<FormDefinition> & { components?: FormDefinition['components'] }> : []
    const forms = await Promise.all(views.filter((view) => view.components?.some((component) => component.type === 'public_form')).map(async (view) => {
      const component = view.components?.find((item) => item.type === 'public_form')
      let questions: Question[] = []
      try { questions = JSON.parse(component?.bindings.questions || '[]') as Question[] } catch { /* invalid legacy config */ }
      let active = false
      let acceptingResponses = false
      try {
        const published = await request<{ view: FormDefinition }>(`/api/v1/v?route=${encodeURIComponent(view.route || '')}`)
        active = true
        acceptingResponses = published.view.public_access?.allow_mutations !== false
      } catch { /* draft or private view */ }
      return { name: view.name || '', label: view.label || view.name || '', route: view.route || '', source_doctype: view.source_doctype || component?.source_doctype || '', questions, active, acceptingResponses }
    }))
    return forms
  },
  async ensureResponseType(): Promise<void> {
    if (!responseTypePromise) responseTypePromise = (async () => {
    const name = RESPONSE_DOCTYPE
    const definition = { name, module: 'Forms', title_field: 'name', fields: [{ fieldname: 'answers_json', label: 'Answers', fieldtype: 'JSON', hidden: false }, { fieldname: 'form_name', label: 'Form', fieldtype: 'Data' }, { fieldname: 'route', label: 'Public Route', fieldtype: 'Data' }, { fieldname: 'form_version', label: 'Form Version', fieldtype: 'Int' }], public_access: { enabled: true, allow_create: true, fields: ['name'], create_fields: ['answers_json'] } }
    await engine.ensureDocType(definition)
    })()
    try { await responseTypePromise } catch (cause) { responseTypePromise = null; throw cause }
  },
  async ensureDocType(definition: { name: string; module: string; title_field: string; fields: Array<{ fieldname: string; fieldtype: string; [key: string]: unknown }>; public_access?: { enabled: boolean; fields: string[]; allow_create?: boolean; create_fields?: string[]; filters?: unknown[]; [key: string]: unknown } }): Promise<void> {
    try {
      await request(`/api/v1/system/doctype?activate=true`, { method: 'POST', body: JSON.stringify(definition) })
    } catch (cause) {
      if (!(cause instanceof EngineError) || cause.status !== 409) throw cause
      const existing = await request<{ status?: string; doctype?: { name?: string; fields?: Array<{ fieldname?: string; fieldtype?: string; [key: string]: unknown }>; public_access?: Record<string, unknown> } }>(`/api/v1/system/doctype/${encodeURIComponent(definition.name)}`)
      if (existing.doctype?.name !== definition.name) throw new Error('Your storefront setup could not load its Engine schema.')
      const currentFields = existing.doctype.fields || []
      const additions = definition.fields.filter((field) => !currentFields.some((current) => current.fieldname === field.fieldname))
      const publicAccess = definition.public_access ? { ...(existing.doctype.public_access || {}), ...definition.public_access } : existing.doctype.public_access
      const publicAccessNeedsUpdate = definition.public_access && Object.entries(definition.public_access).some(([key, value]) => JSON.stringify(existing.doctype?.public_access?.[key]) !== JSON.stringify(value))
      const schemaUpdateRequired = additions.length > 0 || Boolean(publicAccessNeedsUpdate)
      if (schemaUpdateRequired) {
        const merged = { ...existing.doctype, ...definition, fields: [...currentFields, ...additions], public_access: publicAccess }
        await request(`/api/v1/system/doctype/${encodeURIComponent(definition.name)}?activate=true`, { method: 'PUT', body: JSON.stringify(merged) })
      }
      if (existing.status !== 'Active' && !schemaUpdateRequired) throw new Error(`Your storefront setup is not active in Engine. Contact your workspace administrator.`)
    }
  },
  async ensureLifecycleScript(definition: LifecycleScriptDefinition): Promise<void> {
    const scripts = await request<Array<LifecycleScriptDefinition & { is_active?: boolean }>>('/api/v1/system/script')
    const existing = scripts.find((item) => item.name === definition.name)
    if (!existing) {
      await request(`/api/v1/system/script`, { method: 'POST', body: JSON.stringify(definition) })
    } else if (existing.script !== definition.script || existing.doctype !== definition.doctype || existing.event !== definition.event) {
      await request(`/api/v1/system/script/${encodeURIComponent(definition.name)}`, { method: 'PUT', body: JSON.stringify(definition) })
    }
    if (!existing?.is_active) {
      await request(`/api/v1/system/script/${encodeURIComponent(definition.name)}`, { method: 'PUT', body: JSON.stringify({ is_active: true }) })
    }
  },
  async startPublicCheckout(input: { route: string; component_id: string; action_id: string; source_id: string }): Promise<{ capability: string; state: string }> {
    const response = await fetch(`${sitePrefix()}/api/v1/v/checkout`, { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(input) })
    const result = await response.json().catch(() => ({})) as { data?: { capability?: string; state?: string }; error?: string | { message?: string } }
    if (!response.ok || !result.data?.capability) {
      const error = typeof result.error === 'string' ? result.error : result.error?.message
      throw new EngineError(error || 'Payment could not start. Please try again.', response.status)
    }
    return { capability: result.data.capability, state: result.data.state || 'pending' }
  },
  async getPublicCheckoutStatus(capability: string): Promise<string> {
    const response = await fetch(`${sitePrefix()}/api/v1/v/checkout/status`, { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ capability }) })
    const result = await response.json().catch(() => ({})) as { data?: { state?: string }; error?: string | { message?: string } }
    if (!response.ok || !result.data?.state) {
      const error = typeof result.error === 'string' ? result.error : result.error?.message
      throw new EngineError(error || 'Payment status could not be checked.', response.status)
    }
    return result.data.state
  },
  async ensureStorefrontCheckoutView(): Promise<void> {
    const name = 'storefront-public-checkout'
    const route = '/storefront-checkout'
    const payload = await request<unknown>('/api/v1/system/views')
    const views = Array.isArray(payload) ? payload as Array<{ name?: string }> : []
    const exists = views.some((view) => view.name === name)
    const view = {
      name, route, label: 'Storefront checkout', type: 'form', layout: 'single', source_doctype: 'Checkout Attempt',
      public_access: { enabled: true, allow_mutations: true, components: ['checkout'] },
      components: [{ id: 'checkout', type: 'payment_panel', source_doctype: 'Checkout Attempt', actions: [{ id: 'pay', trigger: 'on_submit', type: 'create_transaction', config: { public_checkout: { enabled: true, source_doctype: 'Checkout Attempt', amount_field: 'amount', contact_field: 'contact_phone', provider: 'daraja', currency: 'KES', payment_method_field: 'payment_method_id', purpose_field: 'payment_purpose' } } }] }],
    }
    const result = await request<{ version_id?: string }>(`/api/v1/system/views${exists ? `/${encodeURIComponent(name)}` : ''}`, { method: exists ? 'PUT' : 'POST', body: JSON.stringify(view) })
    if (result.version_id) await request(`/api/v1/system/config/versions/${encodeURIComponent(result.version_id)}/activate`, { method: 'POST', body: '{}' })
    try {
      const workflowRefs = await request<Array<{ definition_id?: string; version?: number }>>('/api/v2/workflow-definitions')
      const workflowVersion = Number(storefrontCheckoutWorkflow.version)
      const existingWorkflow = workflowRefs.find((item) => item.definition_id === storefrontCheckoutWorkflow.id && Number(item.version) === workflowVersion)
      if (!existingWorkflow) {
        const preview = await request<{ status?: string; failure?: string }>('/api/v2/workflow-definitions/preview', { method: 'POST', body: JSON.stringify({ definition: storefrontCheckoutWorkflow, record: {} }) })
        if (preview.status !== 'succeeded') throw new Error(preview.failure || 'The Storefront payment workflow could not pass its safe validation.')
        await request('/api/v2/workflow-definitions', { method: 'POST', headers: { 'Idempotency-Key': `storefront-checkout-payment-v${workflowVersion}` }, body: JSON.stringify(storefrontCheckoutWorkflow) })
      }
    } catch (error) {
      if (error instanceof EngineError && error.status === 403) throw new Error('Your account does not have permission to publish the Storefront payment workflow. Ask a workspace administrator to enable workflow management, then publish again.')
      throw error
    }
  },
  async saveForm(form: FormSummary, activeView?: FormDefinition, acceptingResponses = true): Promise<{ version_id: string }> {
    const bindings = { fields: 'answers_json', questions: JSON.stringify(form.questions), route: form.route, submit_label: 'Send feedback', success_message: 'Thank you for sharing your feedback' }
    let current = activeView
    if (!current) {
      const payload = await request<unknown>('/api/v1/system/views')
      const views = Array.isArray(payload) ? payload as Array<Partial<FormDefinition>> : []
      if (views.some((view) => view.name === form.name)) current = await request<FormDefinition>(`/api/v1/system/views/${encodeURIComponent(form.name)}`)
    }
    const view: FormDefinition = current ?? { name: form.name, route: form.route, label: form.label, source_doctype: form.source_doctype, type: 'form', layout: 'single', components: [], public_access: { enabled: true, allow_mutations: true, components: ['form'] } }
    view.name = form.name; view.route = form.route; view.label = form.label; view.source_doctype = form.source_doctype
    view.public_access = { enabled: true, allow_mutations: acceptingResponses, components: ['form'] }
    view.components = [{ id: 'form', type: 'public_form', source_doctype: form.source_doctype, bindings }]
    const data = await request<{ version_id: string }>(`/api/v1/system/views${current ? `/${encodeURIComponent(form.name)}` : ''}`, { method: current ? 'PUT' : 'POST', body: JSON.stringify(view) })
    return data
  },
  async setResponsesOpen(name: string, open: boolean): Promise<void> {
    const view = await request<FormDefinition>(`/api/v1/system/views/${encodeURIComponent(name)}`)
    if (!view.public_access?.enabled || !view.components?.some((component) => component.type === 'public_form')) throw new Error('This form is not currently published.')
    view.public_access.allow_mutations = open
    const result = await request<{ version_id: string }>(`/api/v1/system/views/${encodeURIComponent(name)}`, { method: 'PUT', body: JSON.stringify(view) })
    await request(`/api/v1/system/config/versions/${encodeURIComponent(result.version_id)}/activate`, { method: 'POST', body: '{}' })
  },
  async activate(versionId: string): Promise<void> { await request(`/api/v1/system/config/versions/${encodeURIComponent(versionId)}/activate`, { method: 'POST', body: '{}' }) },
  async publicView(route: string): Promise<{ view: FormDefinition; public_path_prefix?: string }> { return request(`/api/v1/v?route=${encodeURIComponent(route)}`) },
  async submit(route: string, answers: Record<string, unknown>, eventId: string, companyWebsite = '', urlContext: Record<string, string> = {}): Promise<unknown> { return request(`/api/v1/v?route=${encodeURIComponent(route)}`, { method: 'POST', headers: { 'Idempotency-Key': eventId }, body: JSON.stringify({ answers_json: { __public_form: { answers, url_context: urlContext } }, company_website: companyWebsite }) }) },
  async responses(route: string, limit = 100, offset = 0): Promise<ResponsePage> {
    const payload = await requestEnvelope<FormResponse[]>(`/api/v1/system/forms/responses?route=${encodeURIComponent(route)}&limit=${limit}&offset=${offset}`)
    return { data: payload.data || [], meta: { total: payload.meta?.total ?? payload.data?.length ?? 0 } }
  },
  async responseDetail(route: string, id: string): Promise<FormResponse> {
    return request(`/api/v1/system/forms/responses/${encodeURIComponent(id)}?route=${encodeURIComponent(route)}`)
  },
  async exportResponses(route: string): Promise<string> {
    const headers = new Headers({ Accept: 'text/csv' })
    const token = csrf()
    if (token) headers.set('X-Undakit-CSRF-Token', token)
    const response = await fetch(sitePath(`/api/v1/system/forms/responses/export?route=${encodeURIComponent(route)}`), { headers, credentials: 'include' })
    if (!response.ok) {
      const payload = await response.json().catch(() => ({})) as { error?: { message?: string } }
      throw new EngineError(response.status === 401 || response.status === 403 ? `Sign in to the workspace to export responses (HTTP ${response.status}).` : payload.error?.message || `Engine export failed (${response.status})`, response.status)
    }
    return response.text()
  },
  async track(route: string, event: 'opened'|'started', eventId: string): Promise<void> { await request(`/api/v1/v/forms/analytics?route=${encodeURIComponent(route)}`, { method:'POST', body:JSON.stringify({ event, event_id:eventId }) }) },
  async analytics(route: string, from: string, to: string): Promise<{opened:number;started:number;submitted:number}> { return request(`/api/v1/system/forms/analytics?route=${encodeURIComponent(route)}&from=${from}&to=${to}`) },
  async listRecords<T>(doctype: string, filters: Array<[string, string, unknown]> = [], limit = 100, offset = 0, orderBy = ''): Promise<T[]> {
    const query = new URLSearchParams({ limit: String(limit), offset: String(offset) })
    if (filters.length) query.set('filters', JSON.stringify(filters))
    if (orderBy) query.set('order_by', orderBy)
    return request(`/api/v1/resource/${encodeURIComponent(doctype)}?${query}`)
  },
  async createRecord<T>(doctype: string, fields: Record<string, unknown>, idempotencyKey?: string): Promise<T> {
    return request(`/api/v1/resource/${encodeURIComponent(doctype)}`, { method: 'POST', headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined, body: JSON.stringify(fields) })
  },
  async updateRecord<T>(doctype: string, name: string, fields: Record<string, unknown>): Promise<T> {
    return request(`/api/v1/resource/${encodeURIComponent(doctype)}/${encodeURIComponent(name)}`, { method: 'PUT', body: JSON.stringify(fields) })
  },
  async deleteRecord(doctype: string, name: string): Promise<void> {
    await request(`/api/v1/resource/${encodeURIComponent(doctype)}/${encodeURIComponent(name)}`, { method: 'DELETE' })
  },
  async publicRecords<T>(doctype: string, limit = 100): Promise<T[]> {
    const response = await fetch(sitePath(`/api/v1/public/resource/${encodeURIComponent(doctype)}?limit=${limit}`), { credentials: 'omit', headers: { Accept: 'application/json' } })
    const payload = await response.json().catch(() => ({})) as { data?: T[]; error?: { message?: string } }
    if (!response.ok) throw new EngineError(payload.error?.message || `Engine public read failed (${response.status})`, response.status)
    return payload.data || []
  },
}
