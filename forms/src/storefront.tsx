import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, CakeSlice, Check, Cookie, Milk, Package, ShoppingBag } from 'lucide-react'
import { storefrontImageUrl } from './storefront-files'
import { engine, setResolvedStorefrontTenant, sitePrefix, storefrontTenantPrefix, useDevStorefrontTenant } from './engine'
import { readPublishedStorefront } from './storefront-records'
import { storefrontSlugFromHostname } from './storefront-domain'
import './storefront.css'

type Pack = { id: string; label: string; price: number; available: boolean }
type Product = { id: string; name: string; description: string; image?: string; packs: Pack[] }
type Field = { id: string; label: string; type: 'text'|'short_text'|'long_text'|'textarea'|'date'|'time'|'number'|'email'|'phone'|'select'; required: boolean; options?: string[]; visible_when?: { field_id: string; equals: string } }
type Flow = { id: string; version: number; type: 'product_order'|'custom_request'; title: string; description: string; confirmation?: string; fields: Field[] }
export type StorefrontPreview = { business_name: string; business_kind?: 'dairy'|'bakery'|'general'; primary_color?: string; logo?: string; hero?: { eyebrow: string; title: string; description: string; action: string }; copy?: { catalogue_eyebrow: string; catalogue_title: string; bag_title: string; checkout_title: string }; products: Product[]; flows: Flow[] }
type Storefront = StorefrontPreview
type Line = { product_id: string; pack_size_id: string; quantity: number }
const money = (amount: number) => `KSh ${new Intl.NumberFormat('en-KE').format(amount)}`
const storefrontPath = () => location.pathname.replace(/^\/s\/[^/]+(?=\/)/, '')

export default function HojaStorefront({ previewStore }: { previewStore?: StorefrontPreview }) {
  const [store, setStore] = useState<Storefront | null>(null)
  const [lines, setLines] = useState<Line[]>([])
  const [values, setValues] = useState<Record<string, string>>({})
  const [activeFlow, setActiveFlow] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [reference, setReference] = useState('')
  const [checkoutCapability, setCheckoutCapability] = useState('')
  const [checkoutState, setCheckoutState] = useState('')
  const [checkoutReference, setCheckoutReference] = useState('')
  const [productQuery, setProductQuery] = useState('')
  const [sortOrder, setSortOrder] = useState<'featured'|'name'|'price'>('featured')
  const [availabilityFilter, setAvailabilityFilter] = useState<'available'|'all'>('available')
  const [minPrice, setMinPrice] = useState('')
  const [maxPrice, setMaxPrice] = useState('')
  const [bagNotice, setBagNotice] = useState('')
  const idempotencyKey = useRef(crypto.randomUUID())
  const path = storefrontPath()
  const backToStorefrontHref = path.startsWith('/shop/') && storefrontTenantPrefix() ? `${storefrontTenantPrefix()}${path}` : '/'

  useEffect(() => {
    if (previewStore) {
      setStore(previewStore)
      setActiveFlow(previewStore.flows.find((item) => item.type === 'product_order')?.id || previewStore.flows[0]?.id || '')
      setLines([]); setValues({}); setMessage(''); setReference('')
      return
    }
    const path = storefrontPath()
    const shopPath = path.startsWith('/shop/')
    let requestedSlug = shopPath ? path.split('/')[2] : storefrontSlugFromHostname(location.hostname)
    const hasWorkspaceTenant = shopPath ? Boolean(sitePrefix()) || (import.meta.env.DEV && useDevStorefrontTenant(requestedSlug)) : false
    if (shopPath && !hasWorkspaceTenant) {
      setMessage('This local storefront has not been linked to a workspace yet.')
      return
    }
    if (!requestedSlug && !(import.meta.env.DEV && path === '/storefront')) { setMessage('This storefront address is not available.'); return }
    let active = true
    const resolveAndLoad = async () => {
      if (!shopPath && requestedSlug && !import.meta.env.DEV) {
        const response = await fetch(`/api/cloud/public/storefronts/resolve?hostname=${encodeURIComponent(location.hostname)}`, { headers: { Accept: 'application/json' } })
        const resolution = await response.json().catch(() => ({})) as { tenant_id?: string; slug?: string; message?: string }
        if (!response.ok || !resolution.tenant_id || !resolution.slug) throw new Error(resolution.message || 'This storefront address is not available.')
        if (resolution.slug !== requestedSlug) throw new Error('This storefront address is not available.')
        setResolvedStorefrontTenant(resolution.tenant_id)
      }
      const { settings, products, flows } = await readPublishedStorefront()
      if (requestedSlug && settings.storefront_slug !== requestedSlug) {
        setMessage('This storefront address is not available.')
        return
      }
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
    }
    void resolveAndLoad().catch((error: unknown) => { if (active) setMessage(error instanceof Error ? error.message : 'We could not open this storefront.') })
    return () => { active = false }
  }, [previewStore])

  const flow = store?.flows.find((item) => item.id === activeFlow)
  const quoteFlow = store?.flows.find((item) => item.type === 'custom_request')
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
      const submittedValues = Object.fromEntries(flow.fields
        .filter((field) => !field.visible_when || values[field.visible_when.field_id] === field.visible_when.equals)
        .filter((field) => values[field.id] !== undefined && values[field.id] !== '')
        .map((field) => [field.id, values[field.id]]))
      // Engine validates required DocType columns before before_insert scripts
      // execute. These placeholders only satisfy that first pass; the active
      // tenant lifecycle script replaces them from the flow and catalogue.
      const payload = flow.type === 'product_order'
        ? { flow_id: flow.id, flow_version: flow.version, cart_json: lines, customer_answers_json: submittedValues }
        : { reference: `PENDING-${idempotencyKey.current}`, flow_id: flow.id, flow_version: flow.version, request_data_json: submittedValues }
      const doctype = flow.type === 'product_order' ? 'Checkout Attempt' : 'Customer Request'
      const response = await fetch(`${sitePrefix()}/api/v1/public/resource/${encodeURIComponent(doctype)}`, { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey.current }, body: JSON.stringify(payload) })
      const result = await response.json() as { data?: { reference?: string; name?: string }; reference?: string; name?: string; error?: string | { message?: string } }
      const sourceID = result.data?.name || result.name
      const reference = result.data?.reference || result.reference
      const errorMessage = typeof result.error === 'string' ? result.error : result.error?.message
      if (!response.ok) throw new Error(errorMessage || 'We could not send this. Please try again.')
      if (flow.type === 'product_order') {
        if (!sourceID) throw new Error('We could not start checkout. Please try again.')
        setCheckoutReference(reference || `CHK-${sourceID}`)
        const started = await engine.startPublicCheckout({ route: '/storefront-checkout', component_id: 'checkout', action_id: 'pay', source_id: sourceID })
        setCheckoutCapability(started.capability)
        setCheckoutState(started.state)
        for (let attempt = 0; attempt < 45; attempt++) {
          const state = await engine.getPublicCheckoutStatus(started.capability)
          setCheckoutState(state)
          if (['confirmed', 'failed', 'cancelled', 'expired'].includes(state)) break
          await new Promise((resolve) => window.setTimeout(resolve, 2000))
        }
        return
      }
      if (!reference?.trim()) throw new Error('We could not confirm that your order was saved. Please retry or contact the business.')
      setReference(reference)
    } catch (error) { setMessage(error instanceof Error ? error.message : 'We could not send this. Please try again.') }
    finally { setBusy(false) }
  }

  const checkPaymentStatus = async () => {
    if (!checkoutCapability) return
    setBusy(true); setMessage('')
    try { setCheckoutState(await engine.getPublicCheckoutStatus(checkoutCapability)) }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Payment status could not be checked.') }
    finally { setBusy(false) }
  }

  if (!store) return <main className="hoja-page" style={{ '--hoja-brand': '#0F0F12' } as React.CSSProperties}><section className="hoja-alert" role="status">{message || 'Opening this storefront…'}</section></main>
  if (checkoutState === 'confirmed') return <main className="hoja-page" style={{ '--hoja-brand': store.primary_color || '#0F0F12' } as React.CSSProperties}><section className="hoja-confirm"><span><Check size={22}/></span><p className="eyebrow">PAYMENT CONFIRMED</p><h1>Your order is being prepared.</h1><p>Your payment was confirmed. The store has received your order and will follow up using the contact details you provided.</p>{checkoutReference && <p className="hoja-reference">Checkout reference: <b>{checkoutReference}</b></p>}<a className="primary" href={backToStorefrontHref}>Back to storefront</a></section></main>
  if (checkoutState && ['failed', 'cancelled', 'expired'].includes(checkoutState)) return <main className="hoja-page" style={{ '--hoja-brand': store.primary_color || '#0F0F12' } as React.CSSProperties}><section className="hoja-confirm"><span><Check size={22}/></span><p className="eyebrow">PAYMENT NOT COMPLETED</p><h1>{checkoutState === 'failed' ? 'Payment failed.' : checkoutState === 'cancelled' ? 'Payment cancelled.' : 'Payment request expired.'}</h1><p>Your order is saved, but payment was not confirmed. The store can see its payment status and follow up with you.</p><a className="primary" href={backToStorefrontHref}>Back to storefront</a></section></main>
  if (checkoutCapability) return <main className="hoja-page" style={{ '--hoja-brand': store.primary_color || '#0F0F12' } as React.CSSProperties}><section className="hoja-confirm"><span><ShoppingBag size={22}/></span><p className="eyebrow">PAYMENT IN PROGRESS</p><h1>Approve the payment request.</h1><p>Your order is saved. Check your phone and approve the payment prompt; we’ll update its payment status after verification.</p>{checkoutReference && <p className="hoja-reference">Checkout reference: <b>{checkoutReference}</b></p>}{message && <p className="hoja-alert" role="alert">{message}</p>}<button type="button" className="primary" disabled={busy} onClick={() => void checkPaymentStatus()}>{busy ? 'Checking…' : 'Check payment status'}</button><button type="button" className="secondary" onClick={() => { setCheckoutCapability(''); setCheckoutState(''); setCheckoutReference(''); setMessage(''); idempotencyKey.current = crypto.randomUUID() }}>Return to storefront</button></section></main>
  if (reference) return <main className="hoja-page" style={{ '--hoja-brand': store?.primary_color || '#0F0F12' } as React.CSSProperties}><section className="hoja-confirm"><span><Check size={22}/></span><p className="eyebrow">{flow?.type === 'custom_request' ? 'REQUEST RECEIVED' : 'ORDER RECEIVED'}</p><h1>{flow?.type === 'custom_request' ? 'Request received.' : 'Thank you for your order.'}</h1><p>{flow?.confirmation}</p><p className="hoja-reference">Reference: <b>{reference}</b></p><a className="primary" href={backToStorefrontHref}>Back to storefront</a></section></main>

  return <main className="hoja-page" style={{ '--hoja-brand': store.primary_color || '#0F0F12' } as React.CSSProperties}>
    <header className="hoja-header"><a className="hoja-wordmark" href="#top">{store.logo && storefrontImageUrl(store.logo) ? <img src={storefrontImageUrl(store.logo)} alt=""/> : <span className="hoja-store-name">{store.business_name}</span>}</a><nav aria-label={`${store.business_name} storefront`}><a href="#products">Shop</a>{store.flows.some((item) => item.type === 'custom_request') && <a href="#request" onClick={() => setActiveFlow(store.flows.find((item) => item.type === 'custom_request')?.id || '')}>{store.flows.find((item) => item.type === 'custom_request')?.title || 'Request a quote'}</a>}<a href="#checkout"><ShoppingBag size={16}/> Bag {lines.reduce((sum, item) => sum + item.quantity, 0)}</a></nav></header>
    <section id="top" className="hoja-hero"><div><p className="eyebrow">{store.hero?.eyebrow}</p><h1>{(store.hero?.title || '').split('\n').map((line, index) => <span key={`${line}-${index}`}>{index > 0 && <br/>}{line}</span>)}</h1><p>{store.hero?.description}</p><div className="hoja-actions"><a className="primary" href="#products">{store.hero?.action} <ArrowRight size={16}/></a>{quoteFlow && <button type="button" className="secondary" onClick={() => { setActiveFlow(quoteFlow.id); document.getElementById('request')?.scrollIntoView({ behavior: 'smooth' }) }}>{quoteFlow.title}</button>}</div></div><div className="hoja-hero-art" aria-hidden="true">{store.business_kind === 'bakery' ? <CakeSlice size={74} strokeWidth={1.2}/> : store.business_kind === 'general' ? <Package size={74} strokeWidth={1.2}/> : <Milk size={74} strokeWidth={1.2}/>}</div></section>
    <section id="products" className="hoja-products"><div className="hoja-section-heading"><div><p className="eyebrow">{store.copy?.catalogue_eyebrow}</p><h2>{store.copy?.catalogue_title}</h2></div><p>{visibleProducts.length} of {store.products.length} products</p></div>
      <div className="hoja-discovery"><label className="hoja-search"><span>Find a product</span><input type="search" value={productQuery} onChange={(event) => setProductQuery(event.target.value)} placeholder="Search products or pack sizes" aria-label="Search products or pack sizes" /></label><label className="hoja-sort"><span>Sort by</span><select value={sortOrder} onChange={(event) => setSortOrder(event.target.value as typeof sortOrder)} aria-label="Sort products"><option value="featured">Featured</option><option value="name">Name</option><option value="price">Price: low to high</option></select></label><label className="hoja-stock-filter"><span>Availability</span><select value={availabilityFilter} onChange={(event) => setAvailabilityFilter(event.target.value as typeof availabilityFilter)} aria-label="Filter by availability"><option value="available">Available</option><option value="all">All products</option></select></label><details className="hoja-price-filter"><summary>Price range</summary><div><label>Min KSh<input inputMode="numeric" type="number" min="0" value={minPrice} onChange={(event) => setMinPrice(event.target.value)} aria-label="Minimum price in KSh" /></label><label>Max KSh<input inputMode="numeric" type="number" min="0" value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)} aria-label="Maximum price in KSh" /></label></div></details>{(productQuery || availabilityFilter !== 'available' || minPrice || maxPrice || sortOrder !== 'featured') && <button type="button" className="hoja-clear-filters" onClick={() => { setProductQuery(''); setAvailabilityFilter('available'); setMinPrice(''); setMaxPrice(''); setSortOrder('featured') }}>Clear filters</button>}</div>
      <p className="hoja-bag-notice" role="status" aria-live="polite">{bagNotice}</p>
      {visibleProducts.length ? <div className="hoja-product-grid">{visibleProducts.map((product, index) => <article className={`hoja-product tone-${index % 3}`} key={product.id}><div className="hoja-product-art">{product.image && storefrontImageUrl(product.image) ? <img src={storefrontImageUrl(product.image)} alt={product.name} loading="lazy"/> : <span aria-hidden="true">{store.business_kind === 'bakery' ? index === 0 ? <CakeSlice size={56} strokeWidth={1.3}/> : index === 1 ? <Package size={56} strokeWidth={1.3}/> : <Cookie size={56} strokeWidth={1.3}/> : index === 0 ? <Milk size={56} strokeWidth={1.3}/> : index === 1 ? <Package size={56} strokeWidth={1.3}/> : <Cookie size={56} strokeWidth={1.3}/>}</span>}</div><div className="hoja-product-copy"><h3>{product.name}</h3><p>{product.description}</p>{product.packs.filter((pack) => (availabilityFilter === 'all' || pack.available) && pack.price >= (minPrice === '' ? 0 : Number(minPrice)) && pack.price <= (maxPrice === '' ? Number.POSITIVE_INFINITY : Number(maxPrice))).map((pack) => { const inBag = lines.find((line) => line.product_id === product.id && line.pack_size_id === pack.id)?.quantity ?? 0; return <div className="hoja-pack" key={pack.id}><span>{pack.label}<b>{money(pack.price)}</b></span><button disabled={!pack.available} aria-label={`Add ${pack.label} ${product.name}`} onClick={() => setQuantity(product.id, pack.id, inBag + 1)}>{!pack.available ? 'Unavailable' : inBag ? `Add more · ${inBag} in bag` : 'Add to bag +'}</button></div> })}</div></article>)}</div> : <div className="hoja-empty-results"><h3>No matching products</h3><p>Try a different search or clear the active filters above.</p></div>}
    </section>
    {lines.length > 0 && <a className="hoja-mobile-bag" href="#checkout"><ShoppingBag size={17}/> Review bag · {lines.reduce((sum, item) => sum + item.quantity, 0)} items · {money(total)} <ArrowRight size={16}/></a>}
    <section id="checkout" className="hoja-checkout"><div className="hoja-cart"><p className="eyebrow">{store.copy?.bag_title}</p><h2>{store.copy?.checkout_title}</h2>{lines.length ? lines.map((line) => { const product = store.products.find((item) => item.id === line.product_id)!; const pack = product.packs.find((item) => item.id === line.pack_size_id)!; return <div className="hoja-cart-line" key={`${line.product_id}:${line.pack_size_id}`}><span>{product.name}<small>{pack.label}</small></span><div><button aria-label={`Decrease ${product.name}`} onClick={() => setQuantity(product.id, pack.id, line.quantity - 1)}>−</button><b>{line.quantity}</b><button aria-label={`Increase ${product.name}`} onClick={() => setQuantity(product.id, pack.id, line.quantity + 1)}>+</button></div><strong>{money(pack.price * line.quantity)}</strong></div> }) : <p className="hoja-muted">Add a fresh favourite to get started.</p>}<div className="hoja-total"><span>Estimated total</span><b>{money(total)}</b></div><p className="hoja-muted">Final price is confirmed by the business.</p></div>
      <form id="request" className="hoja-form" onSubmit={submit}><p className="eyebrow">HOW CAN WE HELP?</p><h2>Choose what you need</h2><div className="hoja-flow-picker">{store.flows.map((item) => <button type="button" key={item.id} className={flow?.id === item.id ? 'selected' : ''} onClick={() => { idempotencyKey.current = crypto.randomUUID(); setActiveFlow(item.id); setValues({}) }}><b>{item.title}</b><small>{item.type === 'product_order' ? 'Buy now' : 'Request a quote'}</small></button>)}</div><p className="hoja-flow-description">{flow?.description}</p>
        {flow?.fields.filter((field) => !field.visible_when || values[field.visible_when.field_id] === field.visible_when.equals).map((field) => <label className="hoja-field" key={field.id}>{field.label}{field.type === 'select' ? <select required={field.required} value={values[field.id] || ''} onChange={(event) => { idempotencyKey.current = crypto.randomUUID(); setValues({ ...values, [field.id]: event.target.value }) }}><option value="">Choose one</option>{field.options?.map((option) => <option key={option}>{option}</option>)}</select> : field.type === 'textarea' || field.type === 'long_text' ? <textarea required={field.required} value={values[field.id] || ''} onChange={(event) => { idempotencyKey.current = crypto.randomUUID(); setValues({ ...values, [field.id]: event.target.value }) }}/> : <input required={field.required} type={field.type === 'short_text' ? 'text' : field.type === 'phone' ? 'tel' : ['long_text'].includes(field.type) ? 'text' : ['text', 'short_text', 'date', 'time', 'number', 'email'].includes(field.type) ? field.type : 'text'} value={values[field.id] || ''} onChange={(event) => { idempotencyKey.current = crypto.randomUUID(); setValues({ ...values, [field.id]: event.target.value }) }}/>}</label>)}
        {flow?.type === 'product_order' && lines.length === 0 && <p className="hoja-alert" role="status">Choose at least one available product to place an order.</p>}{message && <p className="hoja-alert" role="alert">{message}</p>}<button className="primary hoja-submit" disabled={busy || (flow?.type === 'product_order' && lines.length === 0)}>{busy ? 'Sending…' : flow?.type === 'custom_request' ? 'Send request for a quote' : `Place order · ${money(total)}`} <ArrowRight size={16}/></button><p className="hoja-privacy">We use your contact details only to follow up on this order or request.</p>
      </form></section>
    <footer className="hoja-footer">{store.business_name} · Storefront by Hoja</footer>
  </main>
}
