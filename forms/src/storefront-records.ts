import { engine } from './engine'

export type StorefrontRecord = { name: string; [field: string]: unknown }

const settingsType = 'Storefront Settings'
const productType = 'Storefront Product'
const flowType = 'Customer Flow'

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
  products: Array<{ id: string; name: string; description: string; image?: string; available: boolean; packs: Array<{ id: string; label: string; price: string; available: boolean }> }>
  flows: Array<{ id: string; type: string; title: string; description: string; enabled: boolean; fields: unknown[] }>
}): Promise<void> {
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
  for (const flow of publishableFlows) {
    const versions = currentFlows.filter((item) => item.flow_id === flow.id)
    const version = Math.max(0, ...versions.map((item) => Number(item.flow_version) || 0)) + 1
    const fields = {
      flow_id: flow.id,
      flow_version: version,
      flow_type: flow.type,
      title: flow.title,
      description: flow.description,
      fields_json: flow.fields,
      confirmation: flow.type === 'custom_request' ? 'Your request has been sent for review.' : 'Your order has been received.',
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
