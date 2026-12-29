import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, Check, ShoppingBag } from 'lucide-react'
import { storefrontImageUrl } from './storefront-files'
import { headingFont, storefrontLook, storefrontPageProps } from './storefront-look'
import { AddProductTile, EditablePhoto, EditablePrice, EditableText, ProductControls } from './storefront-editor'
import type { ShopTextPath, StorefrontEditor } from './storefront-editor'
import { engine, getResolvedStorefrontSlug, setResolvedStorefrontTenant, setResolvedStorefrontSlug, sitePrefix, useDevStorefrontTenant } from './engine'
import { readPublishedStorefront } from './storefront-records'
import { storefrontProductPath, storefrontProductSlug, storefrontSlugFromHostname } from './storefront-domain'
import { beginStorefrontJourney, trackStorefrontEvent } from './storefront-analytics'
import './storefront.css'

type Pack = { id: string; label: string; price: number; available: boolean }
type Product = { id: string; slug?: string; name: string; description: string; category?: string; brand?: string; customer_terms?: string | string[]; search_terms?: string | string[]; keywords?: string | string[]; tags?: string | string[]; image?: string; images?: string[]; packs: Pack[] }
type Field = { id: string; label: string; type: 'text'|'short_text'|'long_text'|'textarea'|'date'|'time'|'number'|'email'|'phone'|'select'; required: boolean; helper_text?: string; options?: string[]; visible_when?: { field_id: string; equals: string } }
type Flow = { id: string; version: number; type: 'product_order'|'custom_request'; title: string; description: string; confirmation?: string; response_expectation?: string; fields: Field[] }
export type StorefrontPreview = { business_name: string; business_kind?: 'dairy'|'bakery'|'general'; primary_color?: string; logo?: string; cover_image?: string; look?: string; heading_font?: string; contact_phone?: string; contact_email?: string; hero?: { eyebrow: string; title: string; description: string; action: string }; copy?: { catalogue_eyebrow: string; catalogue_title: string; bag_title: string; checkout_title: string }; products: Product[]; flows: Flow[] }
type Storefront = StorefrontPreview
export type StorefrontSSRData = { tenant_id: string; slug: string; settings: Record<string, unknown>; products: Record<string, unknown>[]; flows: Record<string, unknown>[]; not_found?: boolean }
type Line = { product_id: string; pack_size_id: string; quantity: number }
type CheckoutRecovery = { phase: 'ready'|'pending'; sourceId: string; reference: string; purchaseToken: string; purchaseReference: string; amount: number; phone: string; phoneFieldId: string; cart: Line[]; answers: Record<string, string>; flowId: string; flowVersion: number; journeyID: string; fieldCount: number; stepCount: number; capability?: string; state?: string; lastTrackedState?: string }

const orderJourneyStepCount = 3
const money = (amount: number) => `KSh ${new Intl.NumberFormat('en-KE').format(amount)}`
const createID = () => {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = [...bytes].map((value) => value.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
const storefrontPath = () => location.pathname.replace(/^\/s\/[^/]+(?=\/)/, '')
const checkoutStorageKey = () => `hoja-checkout:${location.host}:${location.pathname}`
const orderJourneyStorageKey = () => `hoja-order-journey:${location.host}:${location.pathname}`
const readOrderJourney = () => {
  try {
    const value = sessionStorage.getItem(orderJourneyStorageKey())
    return value && /^[a-zA-Z0-9_-]{16,128}$/.test(value) ? value : null
  } catch { return null }
}
const readCheckoutRecovery = (): CheckoutRecovery | null => {
  try {
    const value = sessionStorage.getItem(checkoutStorageKey())
    if (!value) return null
    const parsed = JSON.parse(value) as CheckoutRecovery
    if (parsed && (parsed.phase === 'ready' || parsed.phase === 'pending') && parsed.sourceId && parsed.purchaseToken && parsed.purchaseReference) return parsed
  } catch { /* A blocked or stale session should not stop the storefront. */ }
  return null
}
const fieldHelp = (field: Field, isRequest: boolean) => field.helper_text?.trim() || (
  /phone|mobile|telephone/i.test(`${field.id} ${field.label}`) ? 'So the business can send you updates about this order or request.'
    : /name/i.test(`${field.id} ${field.label}`) ? 'So the business knows who to reply to.'
      : /address/i.test(`${field.id} ${field.label}`) ? 'The business needs this to plan delivery.'
        : isRequest ? 'This helps the business understand your request and reply with the right next step.'
          : 'The business needs this detail to prepare your order.'
)

function decodeSSRJSON(value: unknown): unknown {
  if (typeof value !== 'string') return value
  try { return JSON.parse(value) as unknown } catch { return value }
}

function mapSSRStorefront(data: StorefrontSSRData): Storefront {
  const settings = data.settings
  return {
    business_name: typeof settings.business_name === 'string' ? settings.business_name : data.slug,
    contact_phone: typeof settings.contact_phone === 'string' ? settings.contact_phone : '',
    contact_email: typeof settings.contact_email === 'string' ? settings.contact_email : '',
    business_kind: settings.business_kind === 'dairy' || settings.business_kind === 'bakery' ? settings.business_kind : 'general',
    primary_color: typeof settings.brand_color === 'string' ? settings.brand_color : undefined,
    logo: typeof settings.logo_url === 'string' ? settings.logo_url : typeof settings.logo === 'string' ? settings.logo : undefined,
    cover_image: typeof settings.cover_image_url === 'string' ? settings.cover_image_url : typeof settings.cover_image === 'string' ? settings.cover_image : undefined,
    look: storefrontLook(settings.look), heading_font: headingFont(settings.heading_font, settings.look),
    hero: { eyebrow: typeof settings.hero_eyebrow === 'string' ? settings.hero_eyebrow : '', title: typeof settings.hero_title === 'string' ? settings.hero_title : '', description: typeof settings.hero_description === 'string' ? settings.hero_description : '', action: typeof settings.hero_action === 'string' ? settings.hero_action : '' },
    copy: { catalogue_eyebrow: typeof settings.catalogue_eyebrow === 'string' ? settings.catalogue_eyebrow : '', catalogue_title: typeof settings.catalogue_title === 'string' ? settings.catalogue_title : '', bag_title: typeof settings.bag_title === 'string' ? settings.bag_title : '', checkout_title: typeof settings.checkout_title === 'string' ? settings.checkout_title : '' },
    products: data.products.map((product) => ({
      id: String(product.product_id || product.name || ''), slug: typeof product.product_slug === 'string' ? product.product_slug : undefined,
      name: typeof product.product_name === 'string' ? product.product_name : '', description: typeof product.description === 'string' ? product.description : '',
      category: typeof product.category === 'string' ? product.category.trim() : '', brand: typeof product.brand === 'string' ? product.brand.trim() : '',
      customer_terms: product.customer_terms as string | string[] | undefined, search_terms: product.search_terms as string | string[] | undefined,
      keywords: product.keywords as string | string[] | undefined, tags: product.tags as string | string[] | undefined,
      image: typeof product.image_url === 'string' ? product.image_url : typeof product.image === 'string' ? product.image : undefined,
      images: Array.isArray(decodeSSRJSON(product.images_json)) ? (decodeSSRJSON(product.images_json) as unknown[]).filter((image): image is string => typeof image === 'string' && Boolean(image)) : typeof product.image === 'string' && product.image ? [product.image] : [],
      packs: Array.isArray(decodeSSRJSON(product.pack_sizes_json)) ? (decodeSSRJSON(product.pack_sizes_json) as Record<string, unknown>[]).map((pack) => ({ id: String(pack.id || ''), label: String(pack.label || ''), price: Number(pack.price) || 0, available: Boolean(pack.available && product.available) })) : [],
    })),
    flows: data.flows.map((item) => ({
      id: String(item.flow_id || item.name || ''), version: Number(item.flow_version) || 1,
      type: item.flow_type === 'custom_request' ? 'custom_request' : 'product_order', title: typeof item.title === 'string' ? item.title : '',
      description: typeof item.description === 'string' ? item.description : '', confirmation: typeof item.confirmation === 'string' ? item.confirmation : '',
      response_expectation: typeof item.response_expectation === 'string' ? item.response_expectation : '',
      fields: (decodeSSRJSON(item.fields_json) as Field[] | undefined) || [],
    })),
  }
}

export default function HojaStorefront({ previewStore, editor, initialData }: { previewStore?: StorefrontPreview; editor?: StorefrontEditor; initialData?: StorefrontSSRData }) {
  const [store, setStore] = useState<Storefront | null>(() => initialData ? mapSSRStorefront(initialData) : null)
  const [lines, setLines] = useState<Line[]>([])
  const [values, setValues] = useState<Record<string, string>>({})
  const [activeFlow, setActiveFlow] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [reference, setReference] = useState('')
  const [checkout, setCheckout] = useState<CheckoutRecovery | null>(readCheckoutRecovery)
  const [checkoutTimedOut, setCheckoutTimedOut] = useState(false)
  const paymentStateTracked = useRef(readCheckoutRecovery()?.lastTrackedState || '')
  const checkoutTimedOutTracked = useRef(false)
  const orderJourneyRef = useRef<string | null>(readOrderJourney())
  const checkoutCapability = checkout?.capability || ''
  const checkoutState = checkout?.state || ''
  const checkoutReference = checkout?.purchaseReference || checkout?.reference || ''
  const [productQuery, setProductQuery] = useState(() => new URLSearchParams(location.search).get('q') || '')
  const [sortOrder, setSortOrder] = useState<'featured'|'name'|'price'>(() => {
    const value = new URLSearchParams(location.search).get('sort')
    return value === 'name' || value === 'price' ? value : 'featured'
  })
  const [availabilityFilter, setAvailabilityFilter] = useState<'available'|'all'>(() => new URLSearchParams(location.search).get('availability') === 'all' ? 'all' : 'available')
  const [minPrice, setMinPrice] = useState(() => new URLSearchParams(location.search).get('min') || '')
  const [maxPrice, setMaxPrice] = useState(() => new URLSearchParams(location.search).get('max') || '')
  const [categoryFilter, setCategoryFilter] = useState(() => new URLSearchParams(location.search).get('category') || '')
  const [selectedPackID, setSelectedPackID] = useState('')
  const [selectedImageIndex, setSelectedImageIndex] = useState(0)
  const [requestProductContext, setRequestProductContext] = useState<{ product_id: string; product_name: string; pack_size_id: string; pack_label: string } | null>(() => {
    try {
      const saved = sessionStorage.getItem('hoja-request-product-context')
      if (saved) { sessionStorage.removeItem('hoja-request-product-context'); return JSON.parse(saved) as { product_id: string; product_name: string; pack_size_id: string; pack_label: string } }
    } catch { /* Ignore stale or blocked session storage. */ }
    return null
  })
  const [bagNotice, setBagNotice] = useState('')
  const storeViewTracked = useRef(false)
  const productViewsTracked = useRef(new Set<string>())
  const idempotencyKey = useRef(createID())
  const routeBase = location.pathname.match(/^\/s\/[^/]+\/shop\/[^/]+/)?.[0] || location.pathname.match(/^\/s\/[^/]+/)?.[0] || location.pathname.match(/^\/shop\/[^/]+/)?.[0] || (import.meta.env.DEV && sitePrefix() ? sitePrefix() : '')
  const backToStorefrontHref = routeBase ? `${routeBase}/` : '/'

  useEffect(() => {
    if (previewStore) {
      setStore(previewStore)
      // The owner edits this preview in place, so keep the bag and answers they are trying out.
      setActiveFlow((current) => previewStore.flows.some((item) => item.id === current) ? current : previewStore.flows.find((item) => item.type === 'product_order')?.id || previewStore.flows[0]?.id || '')
      return
    }
    if (initialData) {
      const initial = mapSSRStorefront(initialData)
      setActiveFlow(initial.flows.find((item) => item.type === 'product_order')?.id || initial.flows[0]?.id || '')
      return
    }
    const path = storefrontPath()
    const shopPath = path.startsWith('/shop/')
    const tenantPath = Boolean(location.pathname.match(/^\/s\/[^/]+/))
    let requestedSlug = shopPath ? path.split('/')[2] : tenantPath ? '' : storefrontSlugFromHostname(location.hostname) || getResolvedStorefrontSlug()
    const hasWorkspaceTenant = shopPath ? Boolean(sitePrefix()) || (import.meta.env.DEV && useDevStorefrontTenant(requestedSlug)) : false
    if (shopPath && !hasWorkspaceTenant) {
      setMessage('This local storefront has not been linked to a workspace yet.')
      return
    }
    if (import.meta.env.DEV && !requestedSlug && !tenantPath && path !== '/storefront') { setMessage('This storefront address is not available.'); return }
    let active = true
    const resolveAndLoad = async () => {
      if (!shopPath && !tenantPath && !import.meta.env.DEV) {
        const response = await fetch(`/api/cloud/public/storefronts/resolve?hostname=${encodeURIComponent(location.hostname)}`, { headers: { Accept: 'application/json' } })
        const resolution = await response.json().catch(() => ({})) as { tenant_id?: string; slug?: string; message?: string }
        if (!response.ok || !resolution.tenant_id || !resolution.slug) throw new Error(resolution.message || 'This storefront address is not available.')
        if (requestedSlug && resolution.slug !== requestedSlug) throw new Error('This storefront address is not available.')
        requestedSlug = resolution.slug
        setResolvedStorefrontTenant(resolution.tenant_id)
        setResolvedStorefrontSlug(resolution.slug)
      }
      const { settings, products, flows } = await readPublishedStorefront()
      if (requestedSlug && settings.storefront_slug !== requestedSlug) {
        setMessage('This storefront address is not available.')
        return
      }
      const loadedFlows: Flow[] = flows.map((item) => ({ id: item.flow_id || item.name, version: Number(item.flow_version) || 1, type: item.flow_type === 'custom_request' ? 'custom_request' : 'product_order', title: item.title || '', description: typeof item.description === 'string' ? item.description : '', confirmation: item.confirmation, response_expectation: item.response_expectation, fields: Array.isArray(item.fields_json) ? item.fields_json as Field[] : [] }))
      const loaded: Storefront = {
        business_name: settings.business_name || '',
        contact_phone: typeof settings.contact_phone === 'string' ? settings.contact_phone : '',
        contact_email: typeof settings.contact_email === 'string' ? settings.contact_email : '',
        business_kind: settings.business_kind,
        primary_color: settings.brand_color,
        logo: settings.logo_url || settings.logo,
        cover_image: settings.cover_image_url || settings.cover_image,
        look: storefrontLook(settings.look), heading_font: headingFont(settings.heading_font, settings.look),
        hero: { eyebrow: settings.hero_eyebrow || '', title: settings.hero_title || '', description: settings.hero_description || '', action: settings.hero_action || '' },
        copy: { catalogue_eyebrow: settings.catalogue_eyebrow || '', catalogue_title: settings.catalogue_title || '', bag_title: settings.bag_title || '', checkout_title: settings.checkout_title || '' },
        products: products.map((product) => ({
          id: String(product.product_id || product.name),
          slug: typeof product.product_slug === 'string' ? product.product_slug : undefined,
          name: product.product_name || '',
          description: typeof product.description === 'string' ? product.description : '',
          category: typeof product.category === 'string' ? product.category.trim() : '',
          brand: typeof product.brand === 'string' ? product.brand.trim() : '',
          customer_terms: product.customer_terms as string | string[] | undefined,
          search_terms: product.search_terms as string | string[] | undefined,
          keywords: product.keywords as string | string[] | undefined,
          tags: product.tags as string | string[] | undefined,
          image: product.image_url || product.image || (Array.isArray(product.images_json) ? product.images_json[0] : undefined),
          images: Array.isArray(product.images_json) ? product.images_json.filter((image): image is string => typeof image === 'string' && Boolean(image)) : product.image ? [product.image] : [],
          packs: Array.isArray(product.pack_sizes_json) ? product.pack_sizes_json.map((pack) => ({ ...pack, price: Number(pack.price) || 0, available: Boolean(pack.available && product.available) })) : [],
        })),
        flows: loadedFlows,
      }
      if (!active) return
      setActiveFlow((requestProductContext ? loadedFlows.find((item) => item.type === 'custom_request') : undefined)?.id || loadedFlows.find((item) => item.type === 'product_order')?.id || loadedFlows[0]?.id || '')
      setStore(loaded)
    }
    void resolveAndLoad().catch((error: unknown) => { if (active) setMessage(error instanceof Error ? error.message : 'We could not open this storefront.') })
    return () => { active = false }
  }, [previewStore, initialData])

  const text = (path: ShopTextPath, value: string | undefined) => editor ? <EditableText path={path} value={value || ''} editor={editor}/> : value

  const tabIcon = !previewStore && store?.logo ? storefrontImageUrl(store.logo) : undefined
  useEffect(() => {
    if (!tabIcon) return
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
    if (!link) { link = document.createElement('link'); link.rel = 'icon'; document.head.append(link) }
    link.href = tabIcon
  }, [tabIcon])

  const flow = store?.flows.find((item) => item.id === activeFlow)
  const quoteFlow = store?.flows.find((item) => item.type === 'custom_request')
  const categories = useMemo(() => {
    const counts = new Map<string, number>()
    for (const product of store?.products || []) {
      const category = product.category?.trim()
      if (category) counts.set(category, (counts.get(category) || 0) + 1)
    }
    return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([name, count]) => ({ name, count }))
  }, [store])
  const storeShape = store ? store.products.length <= 1 ? 'single_product' as const : categories.length > 1 ? 'category_driven' as const : 'small_variants' as const : 'single_product' as const
  const showDiscoveryControls = Boolean(store && store.products.length > 1)
  // Keep discovery state shareable and stable across refreshes without changing
  // the path or disturbing any unrelated query parameters.
  useEffect(() => {
    if (!store) return
    const params = new URLSearchParams(location.search)
    const values: [string, string][] = [
      ['q', showDiscoveryControls ? productQuery.trim() : ''], ['category', showDiscoveryControls ? categoryFilter : ''],
      ['availability', showDiscoveryControls && availabilityFilter === 'all' ? 'all' : ''],
      ['sort', showDiscoveryControls && sortOrder !== 'featured' ? sortOrder : ''],
      ['min', showDiscoveryControls ? minPrice : ''], ['max', showDiscoveryControls ? maxPrice : ''],
    ]
    for (const [key, value] of values) value ? params.set(key, value) : params.delete(key)
    const query = params.toString()
    history.replaceState(history.state, '', `${location.pathname}${query ? `?${query}` : ''}${location.hash}`)
  }, [store, showDiscoveryControls, productQuery, categoryFilter, availabilityFilter, sortOrder, minPrice, maxPrice])

  const detailSlug = (() => {
    const match = storefrontPath().match(/^(?:\/shop\/[^/]+)?\/products\/([^/]+)\/?$/)
    if (!match) return ''
    try { return decodeURIComponent(match[1]) } catch { return match[1] }
  })()
  const detailProduct = detailSlug ? store?.products.find((product) => product.id === detailSlug || storefrontProductSlug(product.id, product.slug, product.name) === detailSlug) : undefined
  const detailImages = detailProduct?.images?.length ? detailProduct.images : detailProduct?.image ? [detailProduct.image] : []
  const productHref = (product: Product) => {
    const pathName = location.pathname
    const tenantStoreBase = pathName.match(/^\/s\/[^/]+\/shop\/[^/]+/)?.[0]
    const tenantBase = tenantStoreBase || pathName.match(/^\/s\/[^/]+/)?.[0]
    const shortStoreBase = pathName.match(/^\/shop\/[^/]+/)?.[0]
    const base = tenantBase || shortStoreBase || (import.meta.env.DEV && sitePrefix() ? sitePrefix() : '')
    return new URL(`${base}${storefrontProductPath(product.id, product.slug, product.name)}`, location.origin).href
  }
  const detailPack = detailProduct?.packs.find((pack) => pack.id === selectedPackID)
    || detailProduct?.packs.find((pack) => pack.available)
    || detailProduct?.packs[0]
  useEffect(() => {
    if (store && !previewStore && !storeViewTracked.current) {
      storeViewTracked.current = true
      trackStorefrontEvent('store_view', { storeShape })
    }
  }, [store, previewStore, storeShape])
  useEffect(() => {
    if (store && detailProduct && !previewStore && !productViewsTracked.current.has(detailProduct.id)) {
      productViewsTracked.current.add(detailProduct.id)
      trackStorefrontEvent('product_view', { storeShape })
    }
  }, [store, detailProduct, previewStore, storeShape])
  const visibleProducts = useMemo(() => {
    if (!store) return []
    const query = productQuery.trim().toLocaleLowerCase()
    // An owner editing the shop must still see products that are sold out.
    const activeAvailability = showDiscoveryControls && !editor ? availabilityFilter : 'all'
    const minimum = !showDiscoveryControls || minPrice === '' ? 0 : Number(minPrice)
    const maximum = !showDiscoveryControls || maxPrice === '' ? Number.POSITIVE_INFINITY : Number(maxPrice)
    const products = store.products.filter((product) => {
      if (editor?.newProductId === product.id) return true
      const availablePacks = product.packs.filter((pack) => pack.available)
      const matchingPacks = product.packs.filter((pack) => pack.price >= minimum && pack.price <= maximum && (activeAvailability === 'all' || pack.available))
      const searchValues = [product.name, product.description, product.category || '', product.brand || '', ...product.packs.map((pack) => pack.label)]
      const optionalTerms = [product.customer_terms, product.search_terms, product.keywords, product.tags]
        .flatMap((value) => Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[,;\n]/) : [])
      const activeQuery = showDiscoveryControls ? query : ''
      const activeCategory = showDiscoveryControls ? categoryFilter : ''
      return (activeAvailability === 'all' || availablePacks.length > 0)
        && matchingPacks.length > 0
        && (!activeCategory || product.category?.trim() === activeCategory)
        && (!activeQuery || [...searchValues, ...optionalTerms].some((value) => value.toLocaleLowerCase().includes(activeQuery)))
    })
    const activeSort = showDiscoveryControls ? sortOrder : 'featured'
    if (activeSort === 'name') products.sort((a, b) => a.name.localeCompare(b.name))
    if (activeSort === 'price') products.sort((a, b) => Math.min(...a.packs.filter((pack) => (activeAvailability === 'all' || pack.available) && pack.price >= minimum && pack.price <= maximum).map((pack) => pack.price)) - Math.min(...b.packs.filter((pack) => (activeAvailability === 'all' || pack.available) && pack.price >= minimum && pack.price <= maximum).map((pack) => pack.price)))
    return products
  }, [store, editor, showDiscoveryControls, productQuery, categoryFilter, sortOrder, availabilityFilter, minPrice, maxPrice])
  const total = lines.reduce((sum, line) => {
    const pack = store?.products.find((product) => product.id === line.product_id)?.packs.find((item) => item.id === line.pack_size_id)
    return sum + (pack?.price ?? 0) * line.quantity
  }, 0)
  const getOrderJourneyID = () => {
    if (checkout?.journeyID && checkout.state !== 'confirmed') return checkout.journeyID
    if (orderJourneyRef.current) return orderJourneyRef.current
    const journeyID = beginStorefrontJourney('order')
    orderJourneyRef.current = journeyID
    try { sessionStorage.setItem(orderJourneyStorageKey(), journeyID) } catch { /* Analytics journey continuity is best effort. */ }
    return journeyID
  }
  const setQuantity = (productId: string, packId: string, quantity: number) => {
    idempotencyKey.current = createID()
    const previousQuantity = lines.find((line) => line.product_id === productId && line.pack_size_id === packId)?.quantity || 0
    if (quantity > 0) {
      const product = store?.products.find((item) => item.id === productId)
      const pack = product?.packs.find((item) => item.id === packId)
      const orderFlow = store?.flows.find((item) => item.type === 'product_order')
      if (orderFlow) setActiveFlow(orderFlow.id)
      setBagNotice(`${pack?.label} ${product?.name} added to your bag.`)
      if (quantity > previousQuantity && !previewStore) {
        if (checkout?.state === 'confirmed') {
          saveCheckout(null)
          orderJourneyRef.current = null
          try { sessionStorage.removeItem(orderJourneyStorageKey()) } catch { /* Start a fresh journey below. */ }
        }
        trackStorefrontEvent('add_to_bag', { flowType: 'order', storeShape, journeyID: getOrderJourneyID(), itemCount: lines.reduce((sum, item) => sum + item.quantity, 0) + quantity - previousQuantity })
      }
    }
    setLines((old) => {
      const next = old.filter((line) => line.product_id !== productId || line.pack_size_id !== packId)
      if (quantity > 0) next.push({ product_id: productId, pack_size_id: packId, quantity })
      return next
    })
  }
  const startProductRequest = (product: Product, pack?: Pack) => {
    if (!quoteFlow) return
    const context = { product_id: product.id, product_name: product.name, pack_size_id: pack?.id || '', pack_label: pack?.label || '' }
    setRequestProductContext(context)
    try { sessionStorage.setItem('hoja-request-product-context', JSON.stringify(context)) } catch { /* Context remains in memory when storage is unavailable. */ }
    setActiveFlow(quoteFlow.id)
    setValues({})
    if (detailProduct?.id === product.id) { location.assign(`${backToStorefrontHref}#request`); return }
    document.getElementById('request')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const saveCheckout = (next: CheckoutRecovery | null) => {
    setCheckout(next)
    try {
      if (next) sessionStorage.setItem(checkoutStorageKey(), JSON.stringify(next))
      else sessionStorage.removeItem(checkoutStorageKey())
    } catch { /* Payment state remains usable in the current tab. */ }
  }
  const recordPaymentState = (base: CheckoutRecovery, state: string) => {
    if (!state || paymentStateTracked.current === state) { saveCheckout({ ...base, state }); return }
    paymentStateTracked.current = state
    const terminal = ['confirmed', 'failed', 'cancelled', 'expired'].includes(state)
    const outcome = state === 'confirmed' ? 'confirmed' as const : state === 'failed' ? 'failed' as const : state === 'cancelled' ? 'declined' as const : state === 'expired' ? 'timed_out' as const : 'pending' as const
    if (state === 'confirmed') trackStorefrontEvent('payment_verified', { flowType: 'order', storeShape, journeyID: base.journeyID, itemCount: base.cart.reduce((sum, line) => sum + line.quantity, 0), fieldCount: base.fieldCount, stepCount: base.stepCount, outcome })
    else trackStorefrontEvent('payment_state_changed', { flowType: 'order', storeShape, journeyID: base.journeyID, itemCount: base.cart.reduce((sum, line) => sum + line.quantity, 0), fieldCount: base.fieldCount, stepCount: base.stepCount, outcome })
    saveCheckout({ ...base, state, lastTrackedState: terminal ? state : state })
  }
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!flow) return
    setMessage('')
    setBusy(true)
    try {
      if (previewStore) { setMessage('Preview only. This order or request has not been sent.'); return }
      const submittedValues = Object.fromEntries(flow.fields
        .filter((field) => !field.visible_when || values[field.visible_when.field_id] === field.visible_when.equals)
        .filter((field) => values[field.id] !== undefined && values[field.id] !== '')
        .map((field) => [field.id, values[field.id]]))
      const visibleFieldCount = flow.fields.filter((field) => !field.visible_when || values[field.visible_when.field_id] === field.visible_when.equals).length
      const journeyID = flow.type === 'product_order' ? getOrderJourneyID() : beginStorefrontJourney('request')
      // One order journey has three customer-facing screens: bag/details,
      // payment review, then payment status. Keep these totals stable across
      // checkout, order submission, prompt, and outcome events.
      if (flow.type === 'product_order') trackStorefrontEvent('checkout_started', { flowType: 'order', storeShape, journeyID, itemCount: lines.reduce((sum, line) => sum + line.quantity, 0), fieldCount: visibleFieldCount, stepCount: orderJourneyStepCount })
      // Engine validates required DocType columns before before_insert scripts
      // execute. These placeholders only satisfy that first pass; the active
      // tenant lifecycle script replaces them from the flow and catalogue.
      const purchaseToken = createID()
      const purchaseReference = `ORD-${purchaseToken.replaceAll('-', '').slice(-12).toUpperCase()}`
      const payload = flow.type === 'product_order'
        ? { flow_id: flow.id, flow_version: flow.version, cart_json: lines, customer_answers_json: submittedValues, purchase_token: purchaseToken, purchase_reference: purchaseReference }
        : { reference: `PENDING-${idempotencyKey.current}`, flow_id: flow.id, flow_version: flow.version, request_data_json: submittedValues, product_context_json: requestProductContext }
      const doctype = flow.type === 'product_order' ? 'Checkout Attempt' : 'Customer Request'
      const response = await fetch(`${sitePrefix()}/api/v1/public/resource/${encodeURIComponent(doctype)}`, { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey.current }, body: JSON.stringify(payload) })
      const result = await response.json() as { data?: { reference?: string; name?: string; amount?: number|string; contact_phone?: string; purchase_reference?: string; sales_order_id?: string }; reference?: string; name?: string; error?: string | { message?: string } }
      const sourceID = result.data?.name || result.name
      const reference = result.data?.reference || result.reference
      const errorMessage = typeof result.error === 'string' ? result.error : result.error?.message
      if (!response.ok) throw new Error(errorMessage || 'We could not send this. Please try again.')
      if (flow.type === 'product_order') {
        if (!sourceID) throw new Error('We could not start checkout. Please try again.')
        if (result.data?.sales_order_id) trackStorefrontEvent('order_submitted', { flowType: 'order', storeShape, journeyID, itemCount: lines.reduce((sum, line) => sum + line.quantity, 0), fieldCount: visibleFieldCount, stepCount: orderJourneyStepCount, outcome: 'pending' })
        const phoneField = flow.fields.find((field) => field.type === 'phone' || /phone|mobile|telephone/i.test(`${field.id} ${field.label}`))
        const phone = phoneField ? submittedValues[phoneField.id] || '' : ''
        if (!phone) throw new Error('Add a phone number before checkout.')
        const next: CheckoutRecovery = { phase: 'ready', sourceId: sourceID, reference: reference || `CHK-${sourceID}`, purchaseToken, purchaseReference: result.data?.purchase_reference || purchaseReference, amount: Number(result.data?.amount) || total, phone: result.data?.contact_phone || phone, phoneFieldId: phoneField?.id || 'contact_phone', cart: lines.map((line) => ({ ...line })), answers: submittedValues, flowId: flow.id, flowVersion: flow.version, journeyID, fieldCount: visibleFieldCount, stepCount: orderJourneyStepCount }
        saveCheckout(next)
        setCheckoutTimedOut(false)
        return
      }
      if (!reference?.trim()) throw new Error('We could not confirm that your order was saved. Please retry or contact the business.')
      setReference(reference)
      trackStorefrontEvent('request_submitted', { flowType: 'request', storeShape, journeyID, fieldCount: visibleFieldCount, stepCount: 3, outcome: 'confirmed' })
      setRequestProductContext(null)
      try { sessionStorage.removeItem('hoja-request-product-context') } catch { /* Ignore blocked storage. */ }
    } catch (error) { setMessage(error instanceof Error ? error.message : 'We could not send this. Please try again.') }
    finally { setBusy(false) }
  }

  const sendPaymentPrompt = async () => {
    if (!checkout?.sourceId || !checkout.phone.trim()) return
    setBusy(true); setMessage(''); setCheckoutTimedOut(false)
    checkoutTimedOutTracked.current = false
    try {
      const started = await engine.startPublicCheckout({ route: '/storefront-checkout', component_id: 'checkout', action_id: 'pay', source_id: checkout.sourceId })
      paymentStateTracked.current = ''
      const next = { ...checkout, phase: 'pending' as const, capability: started.capability, state: started.state }
      trackStorefrontEvent('payment_prompt_sent', { flowType: 'order', storeShape, journeyID: checkout.journeyID, itemCount: checkout.cart.reduce((sum, line) => sum + line.quantity, 0), fieldCount: checkout.fieldCount, stepCount: checkout.stepCount, outcome: 'pending' })
      saveCheckout(next)
      recordPaymentState(next, started.state)
    } catch (error) { setMessage(error instanceof Error ? error.message : 'The payment prompt could not be sent. Your order is saved; you can try again.') }
    finally { setBusy(false) }
  }

  const retryPayment = async () => {
    if (!checkout || !checkout.phone.trim()) return
    setBusy(true); setMessage('')
    try {
      const answers = { ...checkout.answers, [checkout.phoneFieldId]: checkout.phone.trim() }
      const response = await fetch(`${sitePrefix()}/api/v1/public/resource/${encodeURIComponent('Checkout Attempt')}`, { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': createID() }, body: JSON.stringify({ flow_id: checkout.flowId, flow_version: checkout.flowVersion, cart_json: checkout.cart, customer_answers_json: answers, purchase_token: checkout.purchaseToken, purchase_reference: checkout.purchaseReference }) })
      const result = await response.json() as { data?: { reference?: string; name?: string; purchase_reference?: string }; reference?: string; name?: string; error?: string | { message?: string } }
      const sourceId = result.data?.name || result.name
      const error = typeof result.error === 'string' ? result.error : result.error?.message
      if (!response.ok || !sourceId) throw new Error(error || 'We could not prepare another payment attempt. Your order reference is unchanged.')
      paymentStateTracked.current = ''
      saveCheckout({ ...checkout, phase: 'ready', sourceId, reference: result.data?.reference || result.reference || `CHK-${sourceId}`, purchaseReference: result.data?.purchase_reference || checkout.purchaseReference, answers, capability: undefined, state: undefined, lastTrackedState: undefined })
      setCheckoutTimedOut(false)
    } catch (error) { setMessage(error instanceof Error ? error.message : 'We could not prepare another payment attempt.') }
    finally { setBusy(false) }
  }

  const checkPaymentStatus = async () => {
    if (!checkoutCapability) return
    setBusy(true); setMessage('')
    try { const state = await engine.getPublicCheckoutStatus(checkoutCapability); if (checkout) recordPaymentState(checkout, state); setCheckoutTimedOut(false) }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Payment status could not be checked.') }
    finally { setBusy(false) }
  }

  useEffect(() => {
    if (!store || !checkout?.capability || checkout.phase !== 'pending' || ['confirmed', 'failed', 'cancelled', 'expired'].includes(checkout.state || '')) return
    let active = true
    let done = false
    const poll = async () => {
      for (let attempt = 0; attempt < 45 && active; attempt++) {
        try {
          const state = await engine.getPublicCheckoutStatus(checkout.capability!)
          if (!active) return
          recordPaymentState(checkout, state)
          if (['confirmed', 'failed', 'cancelled', 'expired'].includes(state)) { done = true; return }
        } catch {
          if (active) setMessage('We could not confirm the result yet. Your payment is still being checked.')
        }
        await new Promise((resolve) => window.setTimeout(resolve, 2000))
      }
      if (active && !done) {
        setCheckoutTimedOut(true)
        if (!checkoutTimedOutTracked.current) {
          checkoutTimedOutTracked.current = true
          trackStorefrontEvent('payment_state_changed', { flowType: 'order', storeShape, journeyID: checkout.journeyID, itemCount: checkout.cart.reduce((sum, line) => sum + line.quantity, 0), fieldCount: checkout.fieldCount, stepCount: checkout.stepCount, outcome: 'timed_out' })
        }
      }
    }
    void poll()
    return () => { active = false }
  }, [store, checkout?.capability])

  if (!store) return <main {...storefrontPageProps(null)}><section className="hoja-alert" role="status">{message || 'Opening this storefront…'}</section></main>
  const supportText = `Hello, I need help with order ${checkoutReference}.`
  const supportHref = store.contact_email
    ? `mailto:${store.contact_email}?subject=${encodeURIComponent(`Order ${checkoutReference}`)}&body=${encodeURIComponent(supportText)}`
    : store.contact_phone
      ? `https://wa.me/${store.contact_phone.replace(/\D/g, '')}?text=${encodeURIComponent(supportText)}`
      : backToStorefrontHref
  const requestSupportText = `Hello, I need an update on request ${reference}.`
  const requestSupportHref = store.contact_email
    ? `mailto:${store.contact_email}?subject=${encodeURIComponent(`Request ${reference}`)}&body=${encodeURIComponent(requestSupportText)}`
    : store.contact_phone
      ? `https://wa.me/${store.contact_phone.replace(/\D/g, '')}?text=${encodeURIComponent(requestSupportText)}`
      : backToStorefrontHref
  const checkoutFlow = checkout ? store.flows.find((item) => item.id === checkout.flowId) : undefined
  const fulfilmentField = checkoutFlow?.fields.find((field) => /delivery|fulfilment|pickup/i.test(`${field.id} ${field.label}`))
  const fulfilmentMethod = fulfilmentField ? checkout?.answers[fulfilmentField.id] : ''
  const checkoutPanel = (
    <section id="checkout" className="hoja-checkout">
      {(lines.length > 0 || editor) && <div className="hoja-cart" aria-label="Your bag">
        <h2>{text('copy.bag_title', store.copy?.bag_title || 'Your bag')}</h2>
        {lines.map((line) => {
          const product = store.products.find((item) => item.id === line.product_id)
          const pack = product?.packs.find((item) => item.id === line.pack_size_id)
          if (!product || !pack) return null // Removed by the owner while editing.
          return <div className="hoja-cart-line" key={`${line.product_id}:${line.pack_size_id}`}>
            <span>{product.name}<small>{pack.label} · {money(pack.price)} each</small></span>
            <div><button type="button" aria-label={`Decrease ${product.name}`} onClick={() => setQuantity(product.id, pack.id, line.quantity - 1)}>−</button><b>{line.quantity}</b><button type="button" aria-label={`Increase ${product.name}`} onClick={() => setQuantity(product.id, pack.id, line.quantity + 1)}>+</button></div>
            <strong>{money(pack.price * line.quantity)}</strong>
          </div>
        })}
        <div className="hoja-total"><span>Product total</span><b>{money(total)}</b></div>
        <p className="hoja-muted">This is the total of the products shown above.</p>
      </div>}
      <form id="request" className="hoja-form" onSubmit={submit}>
        {store.flows.length > 1 && lines.length === 0 && <div className="hoja-flow-picker" aria-label="Choose a customer journey">{store.flows.map((item) => <button type="button" key={item.id} className={flow?.id === item.id ? 'selected' : ''} aria-pressed={flow?.id === item.id} onClick={() => { idempotencyKey.current = createID(); setActiveFlow(item.id) }}><b>{item.title}</b><small>{item.type === 'product_order' ? 'Buy products' : 'Ask the business'}</small></button>)}</div>}
        {flow?.type === 'product_order' && lines.length === 0 && !editor ? <div className="hoja-empty-bag" role="status">
          <h2>Choose a product to start your order.</h2>
          <a className="primary" href="#products">Browse products <ArrowRight size={16}/></a>
        </div> : <>
        <h2>{flow?.type === 'custom_request' ? flow.title : text('copy.checkout_title', store.copy?.checkout_title || 'Your order details')}</h2>
        {lines.length > 0 && flow?.type === 'product_order' && quoteFlow && <button type="button" className="hoja-request-secondary" onClick={() => { setActiveFlow(quoteFlow.id); document.getElementById('request')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }}>Need something else? Send a request</button>}
        {requestProductContext && flow?.type === 'custom_request' && <div className="hoja-request-context"><span>About this product</span><b>{requestProductContext.product_name}</b><small>{requestProductContext.pack_label || 'No option selected'}</small></div>}
        <p className="hoja-flow-description">{flow?.description}</p>
        {flow?.fields.filter((field) => !field.visible_when || values[field.visible_when.field_id] === field.visible_when.equals).map((field) => <label className="hoja-field" key={field.id}>{field.label}{field.type === 'select' ? <select name={field.id} required={field.required} value={values[field.id] || ''} onChange={(event) => { idempotencyKey.current = createID(); setValues((old) => ({ ...old, [field.id]: event.target.value })); setMessage('') }}><option value="">Choose one</option>{field.options?.map((option) => <option key={option}>{option}</option>)}</select> : field.type === 'textarea' || field.type === 'long_text' ? <textarea name={field.id} required={field.required} value={values[field.id] || ''} onChange={(event) => { idempotencyKey.current = createID(); setValues((old) => ({ ...old, [field.id]: event.target.value })); setMessage('') }}/> : <input name={field.id} required={field.required} autoComplete={field.type === 'email' ? 'email' : undefined} type={field.type === 'short_text' ? 'text' : field.type === 'phone' ? 'tel' : ['text', 'long_text', 'short_text', 'date', 'time', 'number', 'email'].includes(field.type) ? field.type : 'text'} value={values[field.id] || ''} onChange={(event) => { idempotencyKey.current = createID(); setValues((old) => ({ ...old, [field.id]: event.target.value })); setMessage('') }}/>}<small>{fieldHelp(field, flow?.type === 'custom_request')}</small></label>)}
        {flow?.type === 'product_order' && lines.length === 0 && <p className="hoja-alert" role="status">Choose at least one available product to place an order.</p>}
        {message && <p className="hoja-alert" role="alert">{message}</p>}
        <button className="primary hoja-submit" disabled={busy || !flow || (flow.type === 'product_order' && lines.length === 0)}>{busy ? 'Sending…' : flow?.type === 'custom_request' ? 'Send request' : `Continue to payment · ${money(total)}`} <ArrowRight size={16}/></button>
        <p className="hoja-privacy">Your contact details are used to fulfil your order or reply to your request.</p>
        </>}
      </form>
    </section>
  )
  if (checkout && checkout.state === 'confirmed') return <main {...storefrontPageProps(store)}><section className="hoja-confirm"><span><Check size={22}/></span><p className="eyebrow">PAYMENT CONFIRMED</p><h1>Your order is being prepared.</h1><p>Your payment was confirmed. The store has received your order and will follow up using the contact details you provided.</p><p className="hoja-reference">Order reference: <b>{checkoutReference}</b></p><a className="primary" href={supportHref}>{store.contact_email || store.contact_phone ? 'Contact the store' : 'Return to the store'}</a><a className="secondary" href={backToStorefrontHref} onClick={() => saveCheckout(null)}>Back to storefront</a></section></main>
  if (checkout && ['failed', 'cancelled', 'expired'].includes(checkout.state || '')) return <main {...storefrontPageProps(store)}><section className="hoja-confirm"><span><ShoppingBag size={22}/></span><p className="eyebrow">PAYMENT NOT CONFIRMED</p><h1>{checkout.state === 'failed' ? 'That payment did not go through.' : checkout.state === 'cancelled' ? 'The payment was cancelled.' : 'The payment request expired.'}</h1><p>Your order is saved with its original reference. You can try again with the same order.</p><p className="hoja-reference">Order reference: <b>{checkoutReference}</b></p><label className="hoja-field">Phone number for the next prompt<input type="tel" value={checkout.phone} onChange={(event) => saveCheckout({ ...checkout, phone: event.target.value })}/><small>Enter the number that should receive the M-Pesa prompt.</small></label>{message && <p className="hoja-alert" role="alert">{message}</p>}<button type="button" className="primary" disabled={busy || !checkout.phone.trim()} onClick={() => void retryPayment()}>{busy ? 'Preparing retry…' : 'Try payment again'}</button><a className="secondary" href={supportHref}>{store.contact_email || store.contact_phone ? 'Contact the store about this order' : 'Return to the store for contact details'}</a><a className="secondary" href={backToStorefrontHref}>Back to storefront</a></section></main>
  if (checkout && checkoutCapability) return <main {...storefrontPageProps(store)}><section className="hoja-confirm"><span><ShoppingBag size={22}/></span><p className="eyebrow">PAYMENT {checkoutTimedOut ? 'STILL BEING CHECKED' : 'PENDING'}</p><h1>{checkoutTimedOut ? 'We are still checking your payment.' : 'Approve the payment request.'}</h1><p>Check your phone and approve the M-Pesa prompt. We’ll show a result after the provider confirms it. If you already entered your PIN, keep this page open or check the status below.</p><p className="hoja-payment-summary"><span>Order reference</span><b>{checkoutReference}</b><span>Amount</span><b>{money(checkout.amount)}</b><span>Prompt sent to</span><b>{checkout.phone}</b>{fulfilmentMethod && <><span>Fulfilment</span><b>{fulfilmentMethod}</b></>}</p>{fulfilmentMethod && <p className="hoja-muted">The store will confirm your {fulfilmentMethod.toLowerCase()} timing. The amount above is the product total.</p>}{message && <p className="hoja-alert" role="status">{message}</p>}<button type="button" className="primary" disabled={busy} onClick={() => void checkPaymentStatus()}>{busy ? 'Checking…' : 'Check payment status'}</button><a className="secondary" href={supportHref}>{store.contact_email || store.contact_phone ? `Contact the store about ${checkoutReference}` : `Return to the store with reference ${checkoutReference}`}</a></section></main>
  if (checkout && checkout.phase === 'ready') return <main {...storefrontPageProps(store)}><section className="hoja-confirm"><span><ShoppingBag size={22}/></span><p className="eyebrow">REVIEW PAYMENT</p><h1>Check these details before the prompt.</h1><p>Your order is saved. Confirm the amount and phone number before sending the M-Pesa prompt.</p><p className="hoja-payment-summary"><span>Order reference</span><b>{checkoutReference}</b><span>Amount</span><b>{money(checkout.amount)}</b><span>Prompt sent to</span><b>{checkout.phone}</b>{fulfilmentMethod && <><span>Fulfilment</span><b>{fulfilmentMethod}</b></>}</p>{fulfilmentMethod && <p className="hoja-muted">The store will confirm your {fulfilmentMethod.toLowerCase()} timing. The amount above is the product total.</p>}{message && <p className="hoja-alert" role="alert">{message}</p>}<button type="button" className="primary" disabled={busy} onClick={() => void sendPaymentPrompt()}>{busy ? 'Sending prompt…' : 'Send M-Pesa prompt'}</button><a className="secondary" href={supportHref}>{store.contact_email || store.contact_phone ? 'Contact the store' : 'Return to storefront'}</a></section></main>
  if (reference) return <main {...storefrontPageProps(store)}><section className="hoja-confirm"><span><Check size={22}/></span><p className="eyebrow">REQUEST RECEIVED</p><h1>Request received.</h1><p>{flow?.confirmation || 'The business has your request and will follow up using the contact details you provided.'}</p><p className="hoja-reference">Request reference: <b>{reference}</b></p>{flow?.response_expectation && <p>Expected reply: {flow.response_expectation}.</p>}<p>If you need to follow up, contact the business and share this reference.</p><a className="primary" href={requestSupportHref}>{store.contact_email || store.contact_phone ? 'Follow up with the business' : 'Back to storefront for contact details'}</a><a className="secondary" href={backToStorefrontHref}>Back to storefront</a></section></main>

  if (detailSlug && detailProduct) return <main {...storefrontPageProps(store)}>
    <header className="hoja-header"><a className="hoja-wordmark" href={backToStorefrontHref}>{store.logo && storefrontImageUrl(store.logo) ? <img src={storefrontImageUrl(store.logo)} alt=""/> : <span className="hoja-store-name">{store.business_name}</span>}</a><nav aria-label={`${store.business_name} storefront`}><a href={backToStorefrontHref}>All products</a><a href={`${backToStorefrontHref}#checkout`}><ShoppingBag size={16}/> Bag {lines.reduce((sum, item) => sum + item.quantity, 0)}</a></nav></header>
    <section className="hoja-product-detail" aria-labelledby="product-detail-title">
      <div className="hoja-detail-gallery"><div className="hoja-detail-art">{detailImages[selectedImageIndex] && storefrontImageUrl(detailImages[selectedImageIndex]) ? <img src={storefrontImageUrl(detailImages[selectedImageIndex])} alt={`${detailProduct.name} photo ${selectedImageIndex + 1} of ${detailImages.length}`}/> : <span className="hoja-detail-fallback" aria-hidden="true">{detailProduct.brand || detailProduct.name}</span>}</div>{detailImages.length > 1 && <div className="hoja-detail-thumbnails" aria-label={`${detailProduct.name} photos`}>{detailImages.map((image, index) => <button type="button" className={index === selectedImageIndex ? 'selected' : ''} key={`${image}-${index}`} aria-label={`Show photo ${index + 1} of ${detailImages.length}`} aria-pressed={index === selectedImageIndex} onClick={() => setSelectedImageIndex(index)}><img src={storefrontImageUrl(image)} alt="" loading="lazy"/></button>)}</div>}</div>
      <div className="hoja-detail-copy"><a className="hoja-detail-back" href={backToStorefrontHref}>← Back to all products</a>{detailProduct.category && <p className="hoja-detail-category">{detailProduct.category}</p>}<h1 id="product-detail-title">{detailProduct.name}</h1>{detailProduct.description && <p className="hoja-detail-description">{detailProduct.description}</p>}
        {detailProduct.packs.length > 1 && <fieldset className="hoja-detail-options"><legend>Choose an option</legend>{detailProduct.packs.map((pack) => <label className={detailPack?.id === pack.id ? 'selected' : ''} key={pack.id}><input type="radio" name="product-option" checked={detailPack?.id === pack.id} onChange={() => { setSelectedPackID(pack.id); if (!previewStore) trackStorefrontEvent("option_selected", { storeShape }) }}/><span><b>{pack.label}</b><small>{pack.available ? 'Available' : 'Sold out'}</small></span><strong>{money(pack.price)}</strong></label>)}</fieldset>}
        {detailPack && <div className="hoja-detail-buy"><div className="hoja-detail-price"><span>{detailProduct.packs.length > 1 ? `Selected: ${detailPack.label}` : detailPack.label}</span><b>{money(detailPack.price)}</b><small>{detailPack.available ? 'Available now' : 'Sold out'}</small></div><p className="hoja-detail-charge">Selected option: <b>{detailPack.label}</b>. Amount charged: <b>{money(detailPack.price)}</b>.</p><button className="primary" disabled={!detailPack.available} onClick={() => { setQuantity(detailProduct.id, detailPack.id, (lines.find((line) => line.product_id === detailProduct.id && line.pack_size_id === detailPack.id)?.quantity || 0) + 1); document.getElementById("checkout")?.scrollIntoView({ behavior: "smooth", block: "start" }) }}>Add to bag · {money(detailPack.price)}</button>{quoteFlow && <button className="secondary" onClick={() => startProductRequest(detailProduct, detailPack)}>Ask about this option</button>}</div>}
      </div>
    </section>
    {checkoutPanel}

    <footer className="hoja-footer"><span>{store.business_name} · Storefront by Hoja</span>{store.contact_phone && <a href={`tel:${store.contact_phone}`}>Call {store.contact_phone}</a>}{store.contact_email && <a href={`mailto:${store.contact_email}`}>Email the store</a>}</footer>
  </main>

  const heroTitle = store.hero?.title.trim() || store.business_name
  const hasCover = Boolean(store.cover_image && storefrontImageUrl(store.cover_image))
  const showHero = Boolean(editor || hasCover || store.hero?.title.trim() || store.hero?.description.trim())
  return <main {...storefrontPageProps(store)}>
    <header className="hoja-header"><a className="hoja-wordmark" href="#top">{store.logo && storefrontImageUrl(store.logo) ? <img src={storefrontImageUrl(store.logo)} alt=""/> : <span className="hoja-store-name">{text('business_name', store.business_name)}</span>}</a>{editor && <EditablePhoto target="logo" label={store.logo ? 'Change logo' : 'Add logo'} editor={editor}/>}<nav aria-label={`${store.business_name} storefront`}><a href="#products">Shop</a>{quoteFlow && <a href="#request" onClick={() => setActiveFlow(quoteFlow.id)}>{quoteFlow.title || 'Send a request'}</a>}<a href="#checkout"><ShoppingBag size={16}/> Bag {lines.reduce((sum, item) => sum + item.quantity, 0)}</a></nav></header>
    {showHero && <section id="top" className={`hoja-hero${store.products.length <= 2 ? ' compact' : ''}${hasCover ? ' has-cover' : ''}`}><div><h1>{editor ? text('hero.title', store.hero?.title) : heroTitle.split('\n').map((line, index) => <span key={`${line}-${index}`}>{index > 0 && <br/>}{line}</span>)}</h1>{(editor || store.hero?.description) && <p>{text('hero.description', store.hero?.description)}</p>}<div className="hoja-actions"><a className="primary" href="#products">{text('hero.action', store.hero?.action || 'Browse products')} <ArrowRight size={16}/></a>{quoteFlow && <button type="button" className="secondary" onClick={() => { setActiveFlow(quoteFlow.id); document.getElementById('request')?.scrollIntoView({ behavior: 'smooth' }) }}>{quoteFlow.title}</button>}</div></div>{(hasCover || editor) && <div className="hoja-hero-art" aria-hidden={editor ? undefined : true}>{editor && <EditablePhoto target="cover_image" label={hasCover ? 'Change cover photo' : 'Add cover photo'} editor={editor}/>}{hasCover && <img src={storefrontImageUrl(store.cover_image || '')} alt=""/>}</div>}</section>}
    <section id="products" className={`hoja-products${store.products.length <= 2 && !editor ? ' few-products' : ''}`}><div className="hoja-section-heading"><h2>{text('copy.catalogue_title', store.copy?.catalogue_title || 'Products')}</h2><p>{visibleProducts.length} of {store.products.length} products</p></div>
      {showDiscoveryControls && <label className="hoja-search hoja-search-primary"><span>Find a product</span><input type="search" value={productQuery} onChange={(event) => setProductQuery(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && productQuery.trim() && !previewStore) trackStorefrontEvent('search_submitted', { storeShape }) }} placeholder="Search products, brands, or options" aria-label="Search products, brands, or options"/></label>}
      {store.products.length > 1 && categories.length > 0 && <nav className="hoja-category-nav" aria-label="Product categories"><button type="button" className={!categoryFilter ? 'selected' : ''} aria-current={!categoryFilter ? 'page' : undefined} onClick={() => setCategoryFilter('')}>All products <span>{store.products.length}</span></button>{categories.map(({ name, count }) => <button type="button" key={name} className={categoryFilter === name ? 'selected' : ''} aria-current={categoryFilter === name ? 'page' : undefined} onClick={() => setCategoryFilter(categoryFilter === name ? '' : name)}>{name}<span>{count}</span></button>)}</nav>}
      {showDiscoveryControls && <div className="hoja-discovery"><label className="hoja-sort"><span>Sort by</span><select value={sortOrder} onChange={(event) => setSortOrder(event.target.value as typeof sortOrder)} aria-label="Sort products"><option value="featured">Featured</option><option value="name">Name</option><option value="price">Price: low to high</option></select></label><label className="hoja-stock-filter"><span>Availability</span><select value={availabilityFilter} onChange={(event) => setAvailabilityFilter(event.target.value as typeof availabilityFilter)} aria-label="Filter by availability"><option value="available">Available</option><option value="all">All products</option></select></label><details className="hoja-price-filter"><summary>Price range</summary><div><label>Min KSh<input inputMode="numeric" type="number" min="0" value={minPrice} onChange={(event) => setMinPrice(event.target.value)} aria-label="Minimum price in KSh"/></label><label>Max KSh<input inputMode="numeric" type="number" min="0" value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)} aria-label="Maximum price in KSh"/></label></div></details></div>}
      {showDiscoveryControls && (productQuery || categoryFilter || availabilityFilter !== 'available' || minPrice || maxPrice || sortOrder !== 'featured') && <div className="hoja-active-filters" aria-label="Active filters">{productQuery && <span><b>Search:</b> {productQuery}<button type="button" aria-label={`Remove search ${productQuery}`} onClick={() => setProductQuery('')}>×</button></span>}{categoryFilter && <span><b>Category:</b> {categoryFilter}<button type="button" aria-label={`Remove category ${categoryFilter}`} onClick={() => setCategoryFilter('')}>×</button></span>}{availabilityFilter === 'all' && <span><b>Availability:</b> All products<button type="button" aria-label="Remove availability filter" onClick={() => setAvailabilityFilter('available')}>×</button></span>}{minPrice && <span><b>Min:</b> {money(Number(minPrice))}<button type="button" aria-label="Remove minimum price" onClick={() => setMinPrice('')}>×</button></span>}{maxPrice && <span><b>Max:</b> {money(Number(maxPrice))}<button type="button" aria-label="Remove maximum price" onClick={() => setMaxPrice('')}>×</button></span>}{sortOrder !== 'featured' && <span><b>Sort:</b> {sortOrder === 'price' ? 'Price: low to high' : 'Name'}<button type="button" aria-label="Remove sort order" onClick={() => setSortOrder('featured')}>×</button></span>}<button type="button" className="hoja-clear-filters" onClick={() => { setProductQuery(''); setCategoryFilter(''); setAvailabilityFilter('available'); setMinPrice(''); setMaxPrice(''); setSortOrder('featured') }}>Clear all</button></div>}
      <p className="hoja-bag-notice" role="status" aria-live="polite">{bagNotice}</p>
      {visibleProducts.length || editor ? <div className="hoja-product-grid">{visibleProducts.map((product, index) => <article className={`hoja-product tone-${index % 3}`} key={product.id}><a className="hoja-product-art" href={productHref(product)} aria-label={`View ${product.name}`}>{(product.images?.[0] || product.image) && storefrontImageUrl(product.images?.[0] || product.image || "") ? <img src={storefrontImageUrl(product.images?.[0] || product.image || "")} alt={product.name} loading="lazy"/> : <span className="hoja-product-fallback" aria-hidden="true">{product.brand || product.name}</span>}</a>{editor && <EditablePhoto target={`product.${product.id}`} label={product.image ? 'Change photo' : 'Add photo'} editor={editor}/>}<div className="hoja-product-copy">{product.category && <p className="hoja-product-category">{product.category}</p>}<h3>{editor ? <EditableText path={`product.name.${product.id}`} value={product.name} editor={editor} focusOnAdd={editor.newProductId === product.id}/> : <a href={productHref(product)}>{product.name}</a>}</h3><p>{text(`product.description.${product.id}`, product.description)}</p>{product.packs.filter((pack) => editor?.newProductId === product.id || (editor || availabilityFilter === 'all' || !showDiscoveryControls || pack.available) && pack.price >= (!showDiscoveryControls || minPrice === '' ? 0 : Number(minPrice)) && pack.price <= (!showDiscoveryControls || maxPrice === '' ? Number.POSITIVE_INFINITY : Number(maxPrice))).map((pack) => { const inBag = lines.find((line) => line.product_id === product.id && line.pack_size_id === pack.id)?.quantity ?? 0; return <div className="hoja-pack" key={pack.id}><span><b>{editor ? <EditableText path="pack.label" value={pack.label} editor={editor} onText={(label) => editor.onPack(product.id, pack.id, { label })}/> : pack.label}</b>{editor ? <EditablePrice productId={product.id} packId={pack.id} name={[product.name || 'new product', pack.label].filter(Boolean).join(', ')} editor={editor}/> : <strong>{money(pack.price)}</strong>}<small>{pack.available ? 'Available' : 'Sold out'}</small></span><button disabled={!pack.available} aria-label={`Add ${pack.label} ${product.name}`} onClick={() => { if (!inBag && !previewStore) trackStorefrontEvent('option_selected', { storeShape }); setQuantity(product.id, pack.id, inBag + 1) }}>{!pack.available ? 'Sold out' : inBag ? `Add more · ${inBag} in bag` : 'Add to bag +'}</button></div>})}{editor ? <ProductControls productId={product.id} name={product.name} editor={editor}/> : <a className="hoja-product-link" href={productHref(product)}>View details <ArrowRight size={14}/></a>}{quoteFlow && <button type="button" className="hoja-product-request" onClick={() => startProductRequest(product, product.packs.find((pack) => pack.available) || product.packs[0])}>Ask about this item</button>}</div></article>)}{editor && <AddProductTile editor={editor}/>}</div> : <div className="hoja-empty-results"><h3>No matching products</h3><p>Try a nearby category, change your search, or return to the full catalogue.</p><button type="button" className="secondary" onClick={() => { setProductQuery(''); setCategoryFilter(''); setAvailabilityFilter('available'); setMinPrice(''); setMaxPrice(''); setSortOrder('featured') }}>Show all products</button>{categories.filter(({ name }) => name !== categoryFilter).slice(0, 3).map(({ name }) => <button type="button" className="hoja-empty-category" key={name} onClick={() => { setProductQuery(''); setMinPrice(''); setMaxPrice(''); setCategoryFilter(name) }}>Browse {name}</button>)}</div>}
    </section>
    {lines.length > 0 && <a className="hoja-mobile-bag" href="#checkout"><ShoppingBag size={17}/> Review bag · {lines.reduce((sum, item) => sum + item.quantity, 0)} {lines.reduce((sum, item) => sum + item.quantity, 0) === 1 ? 'item' : 'items'} · {money(total)} <ArrowRight size={16}/></a>}
    {checkoutPanel}
    <footer className="hoja-footer"><span>{store.business_name} · Storefront by Hoja</span>{store.contact_phone && <a href={`tel:${store.contact_phone}`}>Call {store.contact_phone}</a>}{store.contact_email && <a href={`mailto:${store.contact_email}`}>Email the store</a>}</footer>
  </main>
}
