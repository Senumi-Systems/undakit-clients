import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, CakeSlice, Check, Cookie, Milk, Package, ShoppingBag } from 'lucide-react'
import { storefrontImageUrl } from './storefront-files'
import { readPublishedStorefront } from './storefront-records'
import './storefront.css'

type Pack = { id: string; label: string; price: number; available: boolean }
type Product = { id: string; name: string; description: string; image?: string; packs: Pack[] }
type Field = { id: string; label: string; type: 'text'|'short_text'|'long_text'|'textarea'|'date'|'time'|'number'|'email'|'phone'|'select'; required: boolean; options?: string[]; visible_when?: { field_id: string; equals: string } }
type Flow = { id: string; version: number; type: 'product_order'|'custom_request'; title: string; description: string; confirmation?: string; fields: Field[] }
export type StorefrontPreview = { business_name: string; business_kind?: 'dairy'|'bakery'|'general'; primary_color?: string; logo?: string; hero?: { eyebrow: string; title: string; description: string; action: string }; copy?: { catalogue_eyebrow: string; catalogue_title: string; bag_title: string; checkout_title: string }; products: Product[]; flows: Flow[] }
type Storefront = StorefrontPreview
type Line = { product_id: string; pack_size_id: string; quantity: number }
type LocalSettings = { published?: boolean; slug: string; business_name: string; business_kind?: 'dairy'|'bakery'|'general'; logo?: string; hero?: StorefrontPreview['hero']; copy?: StorefrontPreview['copy']; products: Array<{ id: string; name: string; description?: string; category?: string; image?: string; available: boolean; packs: Array<{ id: string; label: string; price: string; available: boolean }> }>; flows: Array<{ id: string; type: Flow['type']; title: string; description: string; enabled: boolean; fields: Field[] }> }
const localDemo = (kind: 'dairy'|'bakery'): LocalSettings => kind === 'bakery' ? {
  published: true, slug: 'sweet-crumb', business_name: 'Sweet Crumb', business_kind: 'bakery', hero: { eyebrow: 'BAKED FRESH DAILY', title: 'Fresh bakes.\nCustom cakes.', description: 'Shop today’s bakes or request a custom cake quote for your event.', action: 'Shop bakery' },
  products: [{ id: 'cupcakes', name: 'Celebration cupcakes', description: 'Finished with seasonal buttercream.', available: true, packs: [{ id: '6-pack', label: 'Box of 6', price: '900', available: true }] }, { id: 'sourdough', name: 'Country sourdough', description: 'Naturally leavened and baked fresh each morning.', available: true, packs: [{ id: 'loaf', label: 'One loaf', price: '650', available: true }] }],
  flows: [{ id: 'product-order', type: 'product_order', title: 'Order from the bakery', description: 'Choose products and tell us when and where you would like them.', enabled: true, fields: [{ id: 'contact_name', label: 'Your name', type: 'text', required: true }, { id: 'contact_phone', label: 'Phone number', type: 'text', required: true }, { id: 'delivery_method', label: 'Pickup or delivery', type: 'select', required: true, options: ['Pickup', 'Delivery'] }, { id: 'address', label: 'Delivery address', type: 'text', required: true, visible_when: { field_id: 'delivery_method', equals: 'Delivery' } }] }, { id: 'cake-request', type: 'custom_request', title: 'Request a custom cake', description: 'Share your event details and the bakery will prepare a quote.', enabled: true, fields: [{ id: 'size', label: 'Size or servings', type: 'select', required: true, options: ['8–12 servings', '15–20 servings', '25+ servings'] }, { id: 'flavour', label: 'Flavour', type: 'text', required: true }, { id: 'design', label: 'Theme and design', type: 'textarea', required: true }, { id: 'event_date', label: 'Event date', type: 'date', required: true }, { id: 'ready_by', label: 'Ready by', type: 'time', required: true }, { id: 'contact_name', label: 'Your name', type: 'text', required: true }, { id: 'contact_phone', label: 'Phone number', type: 'text', required: true }] }],
} : {
  published: true, slug: 'milk-house', business_name: 'Milk House', business_kind: 'dairy', hero: { eyebrow: 'DAIRY FROM OUR FARM', title: 'Milk and dairy,\nready when you are.', description: 'Order milk, yoghurt and butter. Choose pickup or delivery at checkout.', action: 'Shop dairy' },
  products: [{ id: 'whole-milk', name: 'Fresh whole milk', description: 'Collected and bottled fresh each morning.', available: true, packs: [{ id: '1l', label: '1 litre bottle', price: '120', available: true }, { id: '500ml', label: '500 ml bottle', price: '70', available: true }] }, { id: 'yoghurt', name: 'Creamy yoghurt', description: 'Slow cultured, smooth and naturally rich.', available: true, packs: [{ id: '500g', label: '500 g jar', price: '180', available: true }] }],
  flows: [{ id: 'product-order', type: 'product_order', title: 'Order dairy', description: 'Choose products and tell us when and where you would like them.', enabled: true, fields: [{ id: 'contact_name', label: 'Your name', type: 'text', required: true }, { id: 'contact_phone', label: 'Phone number', type: 'text', required: true }, { id: 'delivery_method', label: 'Pickup or delivery', type: 'select', required: true, options: ['Pickup', 'Delivery'] }, { id: 'address', label: 'Delivery address', type: 'text', required: true, visible_when: { field_id: 'delivery_method', equals: 'Delivery' } }] }],
}
const defaultHero = (kind?: Storefront['business_kind']) => kind === 'bakery'
  ? { eyebrow: 'BAKED FRESH DAILY', title: 'Fresh bakes.\nCustom cakes.', description: 'Shop today’s bakes or request a custom cake quote for your event.', action: 'Shop bakery' }
  : kind === 'general'
    ? { eyebrow: 'FROM OUR BUSINESS', title: 'Made for\nyour next order.', description: 'Explore what we offer and choose the option that works for you.', action: 'Browse products' }
    : { eyebrow: 'DAIRY FROM OUR FARM', title: 'Milk and dairy,\nready when you are.', description: 'Order milk, yoghurt and butter. Choose pickup or delivery at checkout.', action: 'Shop dairy' }
const money = (amount: number) => `KSh ${new Intl.NumberFormat('en-KE').format(amount)}`
const reserved = new Set(['app', 'api', 'admin', 'auth', 'cdn', 'dashboard', 'help', 'status', 'www'])
const isStorefrontHost = (hostname: string) => {
  const labels = hostname.toLowerCase().split('.')
  return labels.length === 3 && labels[2] === 'app' && labels[1] === 'hoja' && /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(labels[0]) && !reserved.has(labels[0])
}

export default function HojaStorefront({ previewStore }: { previewStore?: StorefrontPreview }) {
  const [store, setStore] = useState<Storefront | null>(null)
  const [lines, setLines] = useState<Line[]>([])
  const [values, setValues] = useState<Record<string, string>>({})
  const [activeFlow, setActiveFlow] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [reference, setReference] = useState('')
  const [productQuery, setProductQuery] = useState('')
  const [sortOrder, setSortOrder] = useState<'featured'|'name'|'price'>('featured')
  const [availabilityFilter, setAvailabilityFilter] = useState<'available'|'all'>('available')
  const [minPrice, setMinPrice] = useState('')
  const [maxPrice, setMaxPrice] = useState('')
  const [bagNotice, setBagNotice] = useState('')
  const idempotencyKey = useRef(crypto.randomUUID())

  useEffect(() => {
    if (previewStore) {
      setStore(previewStore)
      setActiveFlow(previewStore.flows.find((item) => item.type === 'product_order')?.id || previewStore.flows[0]?.id || '')
      setLines([]); setValues({}); setMessage(''); setReference('')
      return
    }
    if (import.meta.env.DEV && location.pathname.startsWith('/shop/')) {
      try {
        const slug = location.pathname.split('/')[2]
        let config = JSON.parse(localStorage.getItem('hoja-storefront-settings-v1') || 'null') as LocalSettings | null
        if (!config && (slug === 'milk-house' || slug === 'sweet-crumb')) {
          config = localDemo(slug === 'sweet-crumb' ? 'bakery' : 'dairy')
          localStorage.setItem('hoja-storefront-settings-v1', JSON.stringify(config))
        }
        if (!config || config.slug !== slug) throw new Error('This local storefront is unavailable. Choose the matching business address in the Storefront workspace first.')
        setStore({ business_name: config.business_name, business_kind: config.business_kind, logo: config.logo, hero: { ...defaultHero(config.business_kind), ...config.hero }, copy: config.copy, products: config.products.map((item) => ({ id: item.id, name: item.name, description: item.description || item.category || '', image: item.image, packs: item.packs.map((pack) => ({ ...pack, available: item.available && pack.available, price: Number(pack.price) })) })), flows: config.flows.filter((item) => item.enabled).map((item) => ({ ...item, version: 1 })) })
        setActiveFlow(config.flows.find((item) => item.enabled && item.type === 'product_order')?.id || config.flows.find((item) => item.enabled)?.id || '')
      } catch (error) { setMessage(error instanceof Error ? error.message : 'This storefront is unavailable.') }
      return
    }
    if (!isStorefrontHost(location.hostname) && !(import.meta.env.DEV && location.pathname === '/storefront')) { setMessage('This storefront address is not available.'); return }
    let active = true
    readPublishedStorefront().then(({ settings, products, flows }) => {
      const loadedFlows: Flow[] = flows.map((item) => ({ id: item.flow_id || item.name, version: Number(item.flow_version) || 1, type: item.flow_type === 'custom_request' ? 'custom_request' : 'product_order', title: item.title || '', description: typeof item.description === 'string' ? item.description : '', confirmation: item.confirmation, fields: Array.isArray(item.fields_json) ? item.fields_json as Field[] : [] }))
      const loaded: Storefront = {
        business_name: settings.business_name || '',
        business_kind: settings.business_kind,
        primary_color: settings.brand_color,
        logo: settings.logo_url || settings.logo,
        hero: { eyebrow: settings.hero_eyebrow || '', title: settings.hero_title || '', description: settings.hero_description || '', action: settings.hero_action || '' },
        copy: { catalogue_eyebrow: settings.catalogue_eyebrow || '', catalogue_title: settings.catalogue_title || '', bag_title: settings.bag_title || '', checkout_title: settings.checkout_title || '' },
        products: products.map((product) => ({ id: product.product_id || product.name, name: product.product_name || '', description: typeof product.description === 'string' ? product.description : '', image: product.image_url || product.image, packs: Array.isArray(product.pack_sizes_json) ? product.pack_sizes_json.map((pack) => ({ ...pack, price: Number(pack.price) || 0, available: Boolean(pack.available && product.available) })) : [] })),
        flows: loadedFlows,
      }
      if (!active) return
      setActiveFlow(loadedFlows.find((item) => item.type === 'product_order')?.id || loadedFlows[0]?.id || '')
      setStore(loaded)
    }).catch((error: unknown) => { if (active) setMessage(error instanceof Error ? error.message : 'We could not open this storefront.') })
    return () => { active = false }
  }, [previewStore])

  const flow = store?.flows.find((item) => item.id === activeFlow)
  const visibleProducts = useMemo(() => {
    if (!store) return []
    const query = productQuery.trim().toLocaleLowerCase()
    const minimum = minPrice === '' ? 0 : Number(minPrice)
    const maximum = maxPrice === '' ? Number.POSITIVE_INFINITY : Number(maxPrice)
    const products = store.products.filter((product) => {
      const availablePacks = product.packs.filter((pack) => pack.available)
      const matchingPacks = product.packs.filter((pack) => pack.price >= minimum && pack.price <= maximum && (availabilityFilter === 'all' || pack.available))
      return (availabilityFilter === 'all' || availablePacks.length > 0) && matchingPacks.length > 0 && (!query || [product.name, product.description, ...product.packs.map((pack) => pack.label)].some((value) => value.toLocaleLowerCase().includes(query)))
    })
    if (sortOrder === 'name') products.sort((a, b) => a.name.localeCompare(b.name))
    if (sortOrder === 'price') products.sort((a, b) => Math.min(...a.packs.filter((pack) => (availabilityFilter === 'all' || pack.available) && pack.price >= minimum && pack.price <= maximum).map((pack) => pack.price)) - Math.min(...b.packs.filter((pack) => (availabilityFilter === 'all' || pack.available) && pack.price >= minimum && pack.price <= maximum).map((pack) => pack.price)))
    return products
  }, [store, productQuery, sortOrder, availabilityFilter, minPrice, maxPrice])
  const total = lines.reduce((sum, line) => {
    const pack = store?.products.find((product) => product.id === line.product_id)?.packs.find((item) => item.id === line.pack_size_id)
    return sum + (pack?.price ?? 0) * line.quantity
  }, 0)
  const setQuantity = (productId: string, packId: string, quantity: number) => {
    idempotencyKey.current = crypto.randomUUID()
    if (quantity > 0) { const product = store?.products.find((item) => item.id === productId); const pack = product?.packs.find((item) => item.id === packId); setBagNotice(`${pack?.label} ${product?.name} added to your bag.`) }
    setLines((old) => {
      const next = old.filter((line) => line.product_id !== productId || line.pack_size_id !== packId)
      if (quantity > 0) next.push({ product_id: productId, pack_size_id: packId, quantity })
      return next
    })
  }
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!flow) return
    setMessage('')
    setBusy(true)
    try {
      if (previewStore) { setMessage('Preview only. This order or request has not been sent.'); return }
      if (import.meta.env.DEV && location.pathname.startsWith('/shop/')) {
        setReference(`LOCAL-${Math.random().toString(36).slice(2, 8).toUpperCase()}`)
        setMessage('')
        return
      }
      const path = flow.type === 'product_order' ? 'orders' : 'requests'
      const payload = flow.type === 'product_order'
        ? { version: 1, flow_id: flow.id, flow_version: flow.version, idempotency_key: idempotencyKey.current, items: lines, delivery_method: values.delivery_method, address: values.address, contact_name: values.contact_name, contact_phone: values.contact_phone, payment_option: values.payment_option }
        : { version: 1, flow_id: flow.id, flow_version: flow.version, idempotency_key: idempotencyKey.current, data: { size: values.size, flavour: values.flavour, filling: values.filling, design: values.design, event_date: values.event_date, ready_by: values.ready_by, reference_file_ids: [], delivery_method: values.delivery_method, address: values.address, contact_name: values.contact_name, contact_phone: values.contact_phone } }
      const response = await fetch(`/api/hoja/v1/${path}`, { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey.current }, body: JSON.stringify(payload) })
      const result = await response.json() as { reference?: string; error?: string }
      if (!response.ok) throw new Error(result.error || 'We could not send this. Please try again.')
      setReference(result.reference || 'Received')
    } catch (error) { setMessage(error instanceof Error ? error.message : 'We could not send this. Please try again.') }
    finally { setBusy(false) }
  }

  if (!store) return <main className="hoja-page" style={{ '--hoja-brand': '#0F0F12' } as React.CSSProperties}><section className="hoja-alert" role="status">{message || 'Opening this storefront…'}</section></main>
  if (reference) return <main className="hoja-page" style={{ '--hoja-brand': store?.primary_color || '#0F0F12' } as React.CSSProperties}><section className="hoja-confirm"><span><Check size={22}/></span><p className="eyebrow">{flow?.type === 'custom_request' ? 'REQUEST RECEIVED' : 'ORDER RECEIVED'}</p><h1>{flow?.type === 'custom_request' ? 'Your baker will be in touch.' : 'Thank you for your order.'}</h1><p>{flow?.confirmation || (flow?.type === 'custom_request' ? 'We’ll review your details and send a quote before you commit.' : 'Our team will confirm availability and fulfilment details.')}</p><p className="hoja-reference">Reference: <b>{reference}</b></p><a className="primary" href="/">Back to storefront</a></section></main>

  return <main className="hoja-page" style={{ '--hoja-brand': store.primary_color || '#0F0F12' } as React.CSSProperties}>
    <header className="hoja-header"><a className="hoja-wordmark" href="#top">{store.logo && storefrontImageUrl(store.logo) ? <img src={storefrontImageUrl(store.logo)} alt=""/> : <span className="hoja-store-name">{store.business_name}</span>}</a><nav aria-label={`${store.business_name} storefront`}><a href="#products">Shop</a>{store.flows.some((item) => item.type === 'custom_request') && <a href="#request" onClick={() => setActiveFlow(store.flows.find((item) => item.type === 'custom_request')?.id || '')}>{store.flows.find((item) => item.type === 'custom_request')?.title || 'Request a quote'}</a>}<a href="#checkout"><ShoppingBag size={16}/> Bag {lines.reduce((sum, item) => sum + item.quantity, 0)}</a></nav></header>
    <section id="top" className="hoja-hero"><div><p className="eyebrow">{store.hero?.eyebrow || defaultHero(store.business_kind).eyebrow}</p><h1>{(store.hero?.title || defaultHero(store.business_kind).title).split('\n').map((line, index) => <span key={`${line}-${index}`}>{index > 0 && <br/>}{line}</span>)}</h1><p>{store.hero?.description || defaultHero(store.business_kind).description}</p><div className="hoja-actions"><a className="primary" href="#products">{store.hero?.action || defaultHero(store.business_kind).action} <ArrowRight size={16}/></a>{store.business_kind === 'bakery' && <button type="button" className="secondary" onClick={() => { setActiveFlow(store.flows.find((item) => item.type === 'custom_request')?.id || ''); document.getElementById('request')?.scrollIntoView({ behavior: 'smooth' }) }}>Request a cake</button>}</div></div><div className="hoja-hero-art" aria-hidden="true">{store.business_kind === 'bakery' ? <CakeSlice size={74} strokeWidth={1.2}/> : store.business_kind === 'general' ? <Package size={74} strokeWidth={1.2}/> : <Milk size={74} strokeWidth={1.2}/>}</div></section>
    <section id="products" className="hoja-products"><div className="hoja-section-heading"><div><p className="eyebrow">{store.copy?.catalogue_eyebrow || (store.business_kind === 'bakery' ? 'FROM THE BAKERY' : store.business_kind === 'general' ? 'OUR PRODUCTS' : 'FROM THE FARM')}</p><h2>{store.copy?.catalogue_title || (store.business_kind === 'bakery' ? 'Available today' : store.business_kind === 'general' ? 'Products' : 'Milk and dairy')}</h2></div><p>{visibleProducts.length} of {store.products.length} products</p></div>
      <div className="hoja-discovery"><label className="hoja-search"><span>Find a product</span><input type="search" value={productQuery} onChange={(event) => setProductQuery(event.target.value)} placeholder="Search products or pack sizes" aria-label="Search products or pack sizes" /></label><label className="hoja-sort"><span>Sort by</span><select value={sortOrder} onChange={(event) => setSortOrder(event.target.value as typeof sortOrder)} aria-label="Sort products"><option value="featured">Featured</option><option value="name">Name</option><option value="price">Price: low to high</option></select></label><label className="hoja-stock-filter"><span>Availability</span><select value={availabilityFilter} onChange={(event) => setAvailabilityFilter(event.target.value as typeof availabilityFilter)} aria-label="Filter by availability"><option value="available">Available</option><option value="all">All products</option></select></label><details className="hoja-price-filter"><summary>Price range</summary><div><label>Min KSh<input inputMode="numeric" type="number" min="0" value={minPrice} onChange={(event) => setMinPrice(event.target.value)} aria-label="Minimum price in KSh" /></label><label>Max KSh<input inputMode="numeric" type="number" min="0" value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)} aria-label="Maximum price in KSh" /></label></div></details>{(productQuery || availabilityFilter !== 'available' || minPrice || maxPrice || sortOrder !== 'featured') && <button type="button" className="hoja-clear-filters" onClick={() => { setProductQuery(''); setAvailabilityFilter('available'); setMinPrice(''); setMaxPrice(''); setSortOrder('featured') }}>Clear filters</button>}</div>
      <p className="hoja-bag-notice" role="status" aria-live="polite">{bagNotice}</p>
      {visibleProducts.length ? <div className="hoja-product-grid">{visibleProducts.map((product, index) => <article className={`hoja-product tone-${index % 3}`} key={product.id}><div className="hoja-product-art">{product.image && storefrontImageUrl(product.image) ? <img src={storefrontImageUrl(product.image)} alt={product.name} loading="lazy"/> : <span aria-hidden="true">{store.business_kind === 'bakery' ? index === 0 ? <CakeSlice size={56} strokeWidth={1.3}/> : index === 1 ? <Package size={56} strokeWidth={1.3}/> : <Cookie size={56} strokeWidth={1.3}/> : index === 0 ? <Milk size={56} strokeWidth={1.3}/> : index === 1 ? <Package size={56} strokeWidth={1.3}/> : <Cookie size={56} strokeWidth={1.3}/>}</span>}</div><div className="hoja-product-copy"><h3>{product.name}</h3><p>{product.description}</p>{product.packs.filter((pack) => (availabilityFilter === 'all' || pack.available) && pack.price >= (minPrice === '' ? 0 : Number(minPrice)) && pack.price <= (maxPrice === '' ? Number.POSITIVE_INFINITY : Number(maxPrice))).map((pack) => { const inBag = lines.find((line) => line.product_id === product.id && line.pack_size_id === pack.id)?.quantity ?? 0; return <div className="hoja-pack" key={pack.id}><span>{pack.label}<b>{money(pack.price)}</b></span><button disabled={!pack.available} aria-label={`Add ${pack.label} ${product.name}`} onClick={() => setQuantity(product.id, pack.id, inBag + 1)}>{!pack.available ? 'Unavailable' : inBag ? `Add more · ${inBag} in bag` : 'Add to bag +'}</button></div> })}</div></article>)}</div> : <div className="hoja-empty-results"><h3>No matching products</h3><p>Try a different search or clear the active filters above.</p></div>}
    </section>
    {lines.length > 0 && <a className="hoja-mobile-bag" href="#checkout"><ShoppingBag size={17}/> Review bag · {lines.reduce((sum, item) => sum + item.quantity, 0)} items · {money(total)} <ArrowRight size={16}/></a>}
    <section id="checkout" className="hoja-checkout"><div className="hoja-cart"><p className="eyebrow">{store.copy?.bag_title || 'YOUR BAG'}</p><h2>{store.copy?.checkout_title || 'Order details'}</h2>{lines.length ? lines.map((line) => { const product = store.products.find((item) => item.id === line.product_id)!; const pack = product.packs.find((item) => item.id === line.pack_size_id)!; return <div className="hoja-cart-line" key={`${line.product_id}:${line.pack_size_id}`}><span>{product.name}<small>{pack.label}</small></span><div><button aria-label={`Decrease ${product.name}`} onClick={() => setQuantity(product.id, pack.id, line.quantity - 1)}>−</button><b>{line.quantity}</b><button aria-label={`Increase ${product.name}`} onClick={() => setQuantity(product.id, pack.id, line.quantity + 1)}>+</button></div><strong>{money(pack.price * line.quantity)}</strong></div> }) : <p className="hoja-muted">Add a fresh favourite to get started.</p>}<div className="hoja-total"><span>Estimated total</span><b>{money(total)}</b></div><p className="hoja-muted">Final price is confirmed by the business.</p></div>
      <form id="request" className="hoja-form" onSubmit={submit}><p className="eyebrow">HOW CAN WE HELP?</p><h2>Choose what you need</h2><div className="hoja-flow-picker">{store.flows.map((item) => <button type="button" key={item.id} className={flow?.id === item.id ? 'selected' : ''} onClick={() => { idempotencyKey.current = crypto.randomUUID(); setActiveFlow(item.id); setValues({}) }}><b>{item.title}</b><small>{item.type === 'product_order' ? 'Buy now' : 'Request a quote'}</small></button>)}</div><p className="hoja-flow-description">{flow?.description}</p>
        {flow?.type === 'custom_request' && <label className="hoja-field">Reference image <input type="file" accept="image/jpeg,image/png,image/webp" onChange={() => setMessage('Image uploads will be enabled when the secure upload endpoint is available.')} /><small>Optional · JPEG, PNG or WebP, up to 8 MB</small></label>}
        {flow?.fields.filter((field) => !field.visible_when || values[field.visible_when.field_id] === field.visible_when.equals).map((field) => <label className="hoja-field" key={field.id}>{field.label}{field.type === 'select' ? <select required={field.required} value={values[field.id] || ''} onChange={(event) => { idempotencyKey.current = crypto.randomUUID(); setValues({ ...values, [field.id]: event.target.value }) }}><option value="">Choose one</option>{field.options?.map((option) => <option key={option}>{option}</option>)}</select> : field.type === 'textarea' ? <textarea required={field.required} value={values[field.id] || ''} onChange={(event) => { idempotencyKey.current = crypto.randomUUID(); setValues({ ...values, [field.id]: event.target.value }) }}/> : <input required={field.required} type={field.type} value={values[field.id] || ''} onChange={(event) => { idempotencyKey.current = crypto.randomUUID(); setValues({ ...values, [field.id]: event.target.value }) }}/>}</label>)}
        {flow?.type === 'product_order' && lines.length === 0 && <p className="hoja-alert" role="status">Choose at least one available product to place an order.</p>}{message && <p className="hoja-alert" role="alert">{message}</p>}<button className="primary hoja-submit" disabled={busy || (flow?.type === 'product_order' && lines.length === 0)}>{busy ? 'Sending…' : flow?.type === 'custom_request' ? 'Send request for a quote' : `Place order · ${money(total)}`} <ArrowRight size={16}/></button><p className="hoja-privacy">We use your contact details only to follow up on this order or request.</p>
      </form></section>
    <footer className="hoja-footer">{store.business_name} · Storefront by Hoja{import.meta.env.DEV && location.pathname.startsWith('/shop/') && <small> Local test · orders are not sent to Engine.</small>}</footer>
  </main>
}
