import { engine } from './engine'

export type StorefrontRecord = { name: string; [field: string]: unknown }

const settingsType = 'Storefront Settings'
const productType = 'Storefront Product'
const flowType = 'Customer Flow'

const field = (fieldname: string, fieldtype: string, label: string, extra: Record<string, unknown> = {}) => ({ fieldname, fieldtype, label, ...extra })
const normalizeJson = (value: unknown): unknown => {
  if (typeof value === 'string') {
    try { return normalizeJson(JSON.parse(value) as unknown) } catch { return value }
  }
  if (Array.isArray(value)) return value.map(normalizeJson)
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => [key, normalizeJson(item)]))
  return value
}
const sameFlowDefinition = (record: StorefrontRecord, flow: { type: string; title: string; description: string; confirmation: string; fields: unknown[] }, confirmation: string) =>
  record.flow_type === flow.type && record.title === flow.title && record.description === flow.description && record.confirmation === confirmation &&
  JSON.stringify(normalizeJson(record.fields_json)) === JSON.stringify(normalizeJson(flow.fields))

const storefrontDocTypes = [
  {
    name: settingsType, module: 'Small Business', title_field: 'business_name', sort_field: 'modified', sort_order: 'DESC',
    public_access: { enabled: true, list: true, read: true, fields: ['business_name', 'business_kind', 'logo', 'brand_color', 'hero_eyebrow', 'hero_title', 'hero_description', 'hero_action', 'catalogue_eyebrow', 'catalogue_title', 'bag_title', 'checkout_title', 'contact_phone', 'contact_email', 'public_policies'], filters: [{ field: 'status', op: 'equals', value: 'published' }], sort_field: 'modified', sort_order: 'DESC', max_limit: 1, cache_max_age: 60 },
    fields: [field('business_name', 'Data', 'Business Name', { reqd: true, in_list_view: true }), field('storefront_slug', 'Data', 'Storefront Slug', { reqd: true, unique: true }), field('business_kind', 'Select', 'Business Type', { options: 'dairy\nbakery\ngeneral', reqd: true, default: 'general' }), field('logo', 'Attach Image', 'Storefront Logo'), field('brand_color', 'Data', 'Brand Colour'), field('hero_eyebrow', 'Data', 'Storefront Header Eyebrow'), field('hero_title', 'Data', 'Storefront Header Title'), field('hero_description', 'Text', 'Storefront Header Description'), field('hero_action', 'Data', 'Storefront Header Action'), field('catalogue_eyebrow', 'Data', 'Catalogue Eyebrow'), field('catalogue_title', 'Data', 'Catalogue Title'), field('bag_title', 'Data', 'Bag Title'), field('checkout_title', 'Data', 'Checkout Title'), field('contact_phone', 'Data', 'Public Contact Phone'), field('contact_email', 'Data', 'Public Contact Email'), field('public_policies', 'Text', 'Public Policies'), field('status', 'Select', 'Publication Status', { options: 'draft\npublished\npaused\narchived', default: 'draft' })],
  },
  {
    name: productType, module: 'Small Business', title_field: 'product_name', sort_field: 'sort_order', sort_order: 'ASC',
    public_access: { enabled: true, list: true, read: true, fields: ['product_id', 'product_name', 'description', 'category', 'image', 'pack_sizes_json', 'available', 'sort_order'], filters: [{ field: 'status', op: 'equals', value: 'published' }], sort_field: 'sort_order', sort_order: 'ASC', max_limit: 100, cache_max_age: 60 },
    fields: [field('product_id', 'Data', 'Stable Product ID', { reqd: true, unique: true }), field('product_name', 'Data', 'Product Name', { reqd: true, in_list_view: true, search_index: true }), field('description', 'Text', 'Product Description'), field('category', 'Data', 'Category'), field('image', 'Attach Image', 'Product Image'), field('pack_sizes_json', 'JSON', 'Pack Sizes'), field('available', 'Check', 'Available', { default: '1' }), field('sort_order', 'Int', 'Sort Order', { default: '100' }), field('status', 'Select', 'Publication Status', { options: 'draft\npublished\narchived', default: 'draft' })],
  },
  {
    name: flowType, module: 'Small Business', title_field: 'title', sort_field: 'modified', sort_order: 'DESC',
    public_access: { enabled: true, list: true, read: true, fields: ['flow_id', 'flow_version', 'flow_type', 'title', 'description', 'fields_json', 'confirmation'], filters: [{ field: 'status', op: 'equals', value: 'published' }], sort_field: 'modified', sort_order: 'DESC', max_limit: 100, cache_max_age: 60 },
    fields: [field('flow_id', 'Data', 'Stable Flow ID', { reqd: true }), field('flow_version', 'Int', 'Flow Version', { reqd: true, default: '1' }), field('flow_type', 'Select', 'Flow Type', { options: 'product_order\ncustom_request\nbooking\nregistration\nservice_request', reqd: true }), field('title', 'Data', 'Customer Flow Title', { reqd: true, in_list_view: true }), field('description', 'Text', 'Customer Flow Description'), field('fields_json', 'JSON', 'Published Field Definitions', { reqd: true }), field('confirmation', 'Text', 'Customer Confirmation Content'), field('status', 'Select', 'Publication Status', { options: 'draft\npublished\npaused\narchived', default: 'draft' })],
  },
]

export async function ensureStorefrontDocTypes(): Promise<void> {
  for (const definition of storefrontDocTypes) {
    try {
      await engine.ensureDocType(definition)
    } catch (error) {
      if (error instanceof Error) throw error
      throw new Error(`Could not set up the storefront workspace. Please try again.`)
    }
  }
}

export async function loadStorefrontRecords() {
  const [settings, products, flows] = await Promise.all([
    engine.listRecords<StorefrontRecord>(settingsType, [], 10),
    engine.listRecords<StorefrontRecord>(productType, [], 100),
    engine.listRecords<StorefrontRecord>(flowType, [], 100),
  ])
  return { settings, products, flows }
}

export async function publishStorefrontRecords(payload: Record<string, unknown> & {
  business_name: string
  slug: string
  business_kind: string
  primary_color: string
  hero: { eyebrow: string; title: string; description: string; action: string }
  copy: { catalogue_eyebrow: string; catalogue_title: string; bag_title: string; checkout_title: string }
  products: Array<{ id: string; name: string; description: string; image?: string; available: boolean; packs: Array<{ id: string; label: string; price: string; available: boolean }> }>
  flows: Array<{ id: string; type: string; title: string; description: string; confirmation: string; enabled: boolean; fields: unknown[] }>
}): Promise<void> {
  await ensureStorefrontDocTypes()
  const existingSettings = await engine.listRecords<StorefrontRecord>(settingsType, [], 10)
  const current = existingSettings.find((record) => record.storefront_slug === payload.slug) || existingSettings[0]
  const settings = {
    business_name: payload.business_name,
    storefront_slug: payload.slug,
    business_kind: payload.business_kind,
    logo: payload.logo || '',
    brand_color: payload.primary_color,
    hero_eyebrow: payload.hero.eyebrow,
    hero_title: payload.hero.title,
    hero_description: payload.hero.description,
    hero_action: payload.hero.action,
    catalogue_eyebrow: payload.copy.catalogue_eyebrow,
    catalogue_title: payload.copy.catalogue_title,
    bag_title: payload.copy.bag_title,
    checkout_title: payload.copy.checkout_title,
    status: 'draft',
  }
  const profile = current
    ? await engine.updateRecord<StorefrontRecord>(settingsType, current.name, settings)
    : await engine.createRecord<StorefrontRecord>(settingsType, settings, `hoja-profile-${payload.slug}`)

  const currentProducts = await engine.listRecords<StorefrontRecord>(productType, [], 100)
  const keepProductIDs = new Set(payload.products.map((product) => product.id))
  for (const product of currentProducts) {
    if (typeof product.product_id === 'string' && !keepProductIDs.has(product.product_id)) {
      await engine.updateRecord(productType, product.name, { status: 'archived' })
    }
  }
  for (const [index, product] of payload.products.entries()) {
    const record = currentProducts.find((item) => item.product_id === product.id)
    const fields = {
      product_id: product.id,
      product_name: product.name,
      description: product.description,
      image: product.image || '',
      pack_sizes_json: product.packs,
      available: product.available ? 1 : 0,
      sort_order: (index + 1) * 10,
      status: 'published',
    }
    if (record) await engine.updateRecord(productType, record.name, fields)
    else await engine.createRecord(productType, fields, `hoja-product-${payload.slug}-${product.id}`)
  }

  const currentFlows = await engine.listRecords<StorefrontRecord>(flowType, [], 100)
  const publishableFlows = payload.flows.filter((flow) => flow.enabled)
  const enabledFlowIDs = new Set(publishableFlows.map((flow) => flow.id))
  for (const old of currentFlows.filter((item) => item.status === 'published' && !enabledFlowIDs.has(String(item.flow_id || '')))) {
    await engine.updateRecord(flowType, old.name, { status: 'archived' })
  }
  for (const flow of publishableFlows) {
    const versions = currentFlows.filter((item) => item.flow_id === flow.id)
    const confirmation = flow.confirmation || (flow.type === 'custom_request' ? 'Your request has been sent for review.' : 'Your order has been received.')
    const latest = [...versions].sort((left, right) => (Number(right.flow_version) || 0) - (Number(left.flow_version) || 0))[0]
    if (latest?.status === 'published' && flow.fields.length > 0 && sameFlowDefinition(latest, flow, confirmation)) {
      for (const duplicate of versions.filter((item) => item.status === 'published' && item.name !== latest.name)) {
        await engine.updateRecord(flowType, duplicate.name, { status: 'archived' })
      }
      continue
    }
    const version = Math.max(0, ...versions.map((item) => Number(item.flow_version) || 0)) + 1
    const fields = {
      flow_id: flow.id,
      flow_version: version,
      flow_type: flow.type,
      title: flow.title,
      description: flow.description,
      fields_json: flow.fields,
      confirmation,
      status: 'published',
    }
    const created = await engine.createRecord<StorefrontRecord>(flowType, fields, `hoja-flow-${payload.slug}-${flow.id}-${version}`)
    for (const old of versions.filter((item) => item.status === 'published')) {
      await engine.updateRecord(flowType, old.name, { status: 'archived' })
    }
    if (!created.name) throw new Error(`Engine did not return a record name for flow “${flow.title}”.`)
  }
  await engine.updateRecord(settingsType, profile.name, { ...settings, status: 'published' })
}

export type PublicStorefrontRecord = {
  name: string
  business_name?: string
  business_kind?: 'dairy'|'bakery'|'general'
  brand_color?: string
  hero_eyebrow?: string
  hero_title?: string
  hero_description?: string
  hero_action?: string
  catalogue_eyebrow?: string
  catalogue_title?: string
  bag_title?: string
  checkout_title?: string
  logo?: string
  logo_url?: string
  storefront_slug?: string
  product_id?: string
  product_name?: string
  description?: string
  category?: string
  image?: string
  image_url?: string
  pack_sizes_json?: Array<{ id: string; label: string; price: string|number; available: boolean }>
  available?: boolean|number
  flow_id?: string
  flow_version?: number
  flow_type?: 'product_order'|'custom_request'
  title?: string
  fields_json?: Array<Record<string, unknown>>
  confirmation?: string
}

export async function readPublishedStorefront(): Promise<{ settings: PublicStorefrontRecord; products: PublicStorefrontRecord[]; flows: PublicStorefrontRecord[] }> {
  const [settings, products, flows] = await Promise.all([
    engine.publicRecords<PublicStorefrontRecord>(settingsType, 1),
    engine.publicRecords<PublicStorefrontRecord>(productType, 100),
    engine.publicRecords<PublicStorefrontRecord>(flowType, 100),
  ])
  const profile = settings[0]
  if (!profile?.business_name) throw new Error('This storefront has not been published.')
  return { settings: profile, products, flows }
}
