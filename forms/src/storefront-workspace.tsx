import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowUp, ArrowDown, ArrowUpRight, Check, ChevronDown, ChevronRight, ClipboardList, Copy, ImagePlus, MoreHorizontal, MousePointerClick, Package, Palette, Plus, Store, Trash2, Undo2 } from 'lucide-react'
import HojaStorefront, { type StorefrontPreview } from './storefront'
import StorefrontOrders from './storefront-orders'
import StorefrontCustomers from './storefront-customers'
import ConfirmDialog from './confirm-dialog'
import { storefrontImageUrl, uploadStorefrontImage } from './storefront-files'
import { applyLook, defaultBrandColor, headingFont, headingFonts, shopColors, storefrontLook, storefrontLooks } from './storefront-look'
import type { HeadingFont, StorefrontLook } from './storefront-look'
import { countQuickChanges, productInStock, QuickProductRow, setProductStock, applyShopImage, applyShopPack, applyShopText, PreviewBoundary } from './storefront-editor'
import type { ShopImageTarget, StorefrontEditor } from './storefront-editor'
import { ensureStorefrontDocTypes, loadStorefrontRecords, publishStorefrontRecords } from './storefront-records'
import { currentTenantID, rememberDevStorefrontTenant, sitePrefix, storefrontTenantPrefix } from './engine'
import './storefront-workspace.css'

type Pack = { id: string; label: string; price: string; available: boolean }
type Product = { id: string; name: string; description: string; category?: string; brand?: string; search_terms?: string; image?: string; images?: string[]; available: boolean; packs: Pack[] }
type FieldType = 'text'|'textarea'|'date'|'time'|'select'|'email'
type Field = { id: string; label: string; type: FieldType; required: boolean; options?: string[]; visible_when?: { field_id: string; equals: string } }
type Flow = { id: string; type: 'product_order'|'custom_request'; title: string; description: string; confirmation: string; response_expectation?: string; fields: Field[]; enabled: boolean }
type HeroCopy = { eyebrow: string; title: string; description: string; action: string }
type StoreCopy = { catalogue_eyebrow: string; catalogue_title: string; bag_title: string; checkout_title: string }
type PaymentSetup = { method: 'bank'|'paybill'|'till'; bank_name: string; paybill?: string; account_number: string; till_number: string; account_id?: string }
type Settings = { version: 1; business_name: string; slug: string; business_kind: 'dairy'|'bakery'|'general'; primary_color: string; look: StorefrontLook; heading_font: HeadingFont; cover_image?: string; logo?: string; contact_phone: string; contact_email: string; hero: HeroCopy; copy: StoreCopy; payment: PaymentSetup; products: Product[]; flows: Flow[]; published: boolean }
type PendingConfirm = { title: string; description: string; confirmLabel?: string; onConfirm: () => void }

const kenyanBanks = [
  { name: 'Absa Bank Kenya', paybill: '303030' },
  { name: 'Co-operative Bank', paybill: '400200' },
  { name: 'Equity Bank', paybill: '247247' },
  { name: 'KCB Bank', paybill: '522522' },
  { name: 'NCBA Bank', paybill: '880100' },
  { name: 'Stanbic Bank Kenya', paybill: '600100' },
  { name: 'Standard Chartered Kenya', paybill: '329329' },
]

function BankPicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(Math.max(0, kenyanBanks.findIndex((bank) => bank.name === value)))
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const selectedIndex = kenyanBanks.findIndex((bank) => bank.name === value)
  const selectedLabel = selectedIndex >= 0 ? value : 'Choose a bank'

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); setOpen(false); triggerRef.current?.focus() }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        setActiveIndex((index) => (index + (event.key === 'ArrowDown' ? 1 : -1) + kenyanBanks.length) % kenyanBanks.length)
      }
      if (event.key === 'Home') { event.preventDefault(); setActiveIndex(0) }
      if (event.key === 'End') { event.preventDefault(); setActiveIndex(kenyanBanks.length - 1) }
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        const bank = kenyanBanks[activeIndex]
        if (bank) { onChange(bank.name); setOpen(false); triggerRef.current?.focus() }
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => { document.removeEventListener('pointerdown', onPointerDown); document.removeEventListener('keydown', onKeyDown) }
  }, [activeIndex, onChange, open])

  return <div className="store-bank-picker" ref={rootRef}>
    <button ref={triggerRef} type="button" className="store-bank-trigger" role="combobox" aria-label="Bank" aria-expanded={open} aria-controls="store-bank-options" aria-haspopup="listbox" onClick={() => { setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0); setOpen((current) => !current) }}>
      <span className={selectedIndex < 0 ? 'is-placeholder' : ''}>{selectedLabel}</span><ChevronDown size={17} aria-hidden="true"/>
    </button>
    {open && <div className="store-bank-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) { setOpen(false); triggerRef.current?.focus() } }}>
      <div className="store-bank-menu" role="listbox" id="store-bank-options" aria-label="Choose a bank">
        <div className="store-bank-menu-heading"><div><b>Choose your bank</b><small>We’ll fill in its M-Pesa Paybill number.</small></div><button type="button" aria-label="Close bank list" onClick={() => { setOpen(false); triggerRef.current?.focus() }}>×</button></div>
        {kenyanBanks.map((bank, index) => <button type="button" role="option" aria-selected={value === bank.name} className={`store-bank-option${activeIndex === index ? ' is-active' : ''}`} key={bank.name} onMouseEnter={() => setActiveIndex(index)} onClick={() => { onChange(bank.name); setOpen(false); triggerRef.current?.focus() }}><span className="store-bank-monogram" aria-hidden="true">{bank.name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2)}</span><span>{bank.name}</span>{value === bank.name && <Check size={17}/>}</button>)}
      </div>
    </div>}
  </div>
}

const heroDefaults = (kind: Settings['business_kind']): HeroCopy => kind === 'bakery'
  ? { eyebrow: 'BAKED FRESH DAILY', title: 'Fresh bakes.\nCustom cakes.', description: 'Shop today’s bakes or request a custom cake quote for your event.', action: 'Shop bakery' }
  : kind === 'general'
    ? { eyebrow: 'FROM OUR BUSINESS', title: 'Made for\nyour next order.', description: 'Explore what we offer and choose the option that works for you.', action: 'Browse products' }
    : { eyebrow: 'DAIRY FROM OUR FARM', title: 'Milk and dairy,\nready when you are.', description: 'Order milk, yoghurt and butter. Choose pickup or delivery at checkout.', action: 'Shop dairy' }
const copyDefaults = (kind: Settings['business_kind']): StoreCopy => kind === 'bakery'
  ? { catalogue_eyebrow: 'FROM THE BAKERY', catalogue_title: 'Available today', bag_title: 'YOUR BAG', checkout_title: 'Order details' }
  : kind === 'general'
    ? { catalogue_eyebrow: 'OUR PRODUCTS', catalogue_title: 'Products', bag_title: 'YOUR BAG', checkout_title: 'Order details' }
    : { catalogue_eyebrow: 'FROM THE FARM', catalogue_title: 'Milk and dairy', bag_title: 'YOUR BAG', checkout_title: 'Order details' }

const key = 'hoja-storefront-settings-v1'
const starter = (kind: Settings['business_kind']): Settings => ({
  version: 1, business_name: kind === 'dairy' ? 'Milk House' : 'Sweet Crumb', slug: kind === 'dairy' ? 'milk-house' : 'sweet-crumb', business_kind: kind, primary_color: defaultBrandColor, look: 'clean', heading_font: 'modern', contact_phone: '', contact_email: '', hero: heroDefaults(kind), copy: copyDefaults(kind), payment: { method: 'till', bank_name: '', paybill: '', account_number: '', till_number: '' }, published: false,
  products: kind === 'dairy' ? [
    { id: 'whole-milk', name: 'Fresh whole milk', description: 'Collected and bottled fresh each morning.', available: true, packs: [{ id: '1l', label: '1 litre bottle', price: '120', available: true }, { id: '500ml', label: '500 ml bottle', price: '70', available: true }] },
    { id: 'yoghurt', name: 'Creamy yoghurt', description: 'Slow cultured, smooth and naturally rich.', available: true, packs: [{ id: '500g', label: '500 g jar', price: '180', available: true }] },
  ] : [
    { id: 'cupcakes', name: 'Celebration cupcakes', description: 'Finished with seasonal buttercream.', available: true, packs: [{ id: '6-pack', label: 'Box of 6', price: '900', available: true }] },
    { id: 'sourdough', name: 'Country sourdough', description: 'Naturally leavened and baked fresh each morning.', available: true, packs: [{ id: 'loaf', label: 'One loaf', price: '650', available: true }] },
  ],
  flows: [
    { id: 'product-order', type: 'product_order', title: kind === 'dairy' ? 'Order dairy' : 'Order from the bakery', description: 'Choose products and tell us when and where you would like them.', confirmation: 'Your order has been received.', enabled: true, fields: [{ id: 'contact_name', label: 'Your name', type: 'text', required: true }, { id: 'contact_phone', label: 'Phone number', type: 'text', required: true }, { id: 'delivery_method', label: 'Pickup or delivery', type: 'select', required: true, options: ['Pickup', 'Delivery'] }, { id: 'address', label: 'Delivery address', type: 'text', required: true, visible_when: { field_id: 'delivery_method', equals: 'Delivery' } }] },
    ...(kind === 'bakery' ? [{ id: 'cake-request', type: 'custom_request' as const, title: 'Request a custom cake', description: 'Share the event details. The bakery will review your request and prepare a quote.', confirmation: 'Your request has been sent for review.', response_expectation: 'Within 2 business days', enabled: true, fields: [{ id: 'size', label: 'Size or servings', type: 'select' as const, required: true, options: ['8–12 servings', '15–20 servings', '25+ servings'] }, { id: 'flavour', label: 'Flavour', type: 'text' as const, required: true }, { id: 'filling', label: 'Filling', type: 'text' as const, required: false }, { id: 'design', label: 'Theme and design', type: 'textarea' as const, required: true }, { id: 'event_date', label: 'Event date', type: 'date' as const, required: true }, { id: 'ready_by', label: 'Ready by', type: 'time' as const, required: true }, { id: 'contact_name', label: 'Your name', type: 'text' as const, required: true }, { id: 'contact_phone', label: 'Phone number', type: 'text' as const, required: true }, { id: 'delivery_method', label: 'Pickup or delivery', type: 'select' as const, required: true, options: ['Pickup', 'Delivery'] }, { id: 'address', label: 'Delivery address', type: 'text' as const, required: true, visible_when: { field_id: 'delivery_method', equals: 'Delivery' } }] }] : []),
  ],
})
const safeSlug = (value: string) => value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '').slice(0, 63)
const jsonArray = <T,>(value: unknown): T[] => {
  if (Array.isArray(value)) return value as T[]
  if (typeof value !== 'string') return []
  try { const parsed: unknown = JSON.parse(value); return Array.isArray(parsed) ? parsed as T[] : [] } catch { return [] }
}

function ColourChoices({ value, onPick, onChange }: { value: string; onPick: (color: string) => void; onChange: (color: string) => void }) {
  return <div className="store-colours"><div role="radiogroup" aria-label="Shop colour">{shopColors.map((color) => { const selected = value.toUpperCase() === color.value; return <button type="button" key={color.value} role="radio" aria-checked={selected} aria-label={color.name} title={color.name} className={selected ? 'selected' : ''} style={{ background: color.value }} onClick={() => onPick(color.value)}/> })}</div><label className="store-more-colours"><input type="color" aria-label="More colours" value={value} onChange={(event) => onChange(event.target.value)}/>More colours</label></div>
}

function FontChoices({ value, onPick, labelledBy }: { value: HeadingFont; onPick: (font: HeadingFont) => void; labelledBy?: string }) {
  return <div className="store-design-looks store-fonts" role="radiogroup" aria-labelledby={labelledBy} aria-label={labelledBy ? undefined : 'Heading font'}>{headingFonts.map((font) => <button type="button" key={font.id} role="radio" aria-checked={value === font.id} title={`${font.name} heading font`} className={`is-${font.id}${value === font.id ? ' selected' : ''}`} onClick={() => onPick(font.id)}>{font.name}</button>)}</div>
}

export default function StorefrontWorkspace() {
  const [settings, setSettings] = useState<Settings>(() => starter('dairy'))
  const [kind, setKind] = useState<Settings['business_kind']>('dairy')
  const validSections = ['orders', 'customers', 'business', 'products', 'flows', 'preview'] as const
  type WorkspaceSection = typeof validSections[number]
  const sectionInAddress = () => {
    const value = new URLSearchParams(location.search).get('section') as WorkspaceSection | null
    return value && validSections.includes(value) ? value : null
  }
  // The forms are the main way to edit. The preview editor is optional.
  const [openSection, setSectionState] = useState<WorkspaceSection>(() => sectionInAddress() || 'business')
  const [editingProductId, setEditingProductId] = useState<string | null>(null)
  const [editingFlowId, setEditingFlowId] = useState<string | null>(null)
  const [editingFieldId, setEditingFieldId] = useState<string | null>(null)
  const [savedSnapshot, setSavedSnapshot] = useState(() => JSON.stringify({ ...starter('dairy'), published: false }))
  // Leaving the preview editor returns to the form the owner came from.
  const lastForm = useRef<WorkspaceSection>('business')
  const setSection = (next: WorkspaceSection) => {
    if (next === 'preview' && openSection !== 'preview') lastForm.current = openSection
    setSectionState(next)
    if (next !== 'products') setEditingProductId(null)
    if (next !== 'flows') { setEditingFlowId(null); setEditingFieldId(null) }
    const params = new URLSearchParams(location.search)
    params.set('workspace', 'storefront')
    params.set('section', next)
    params.delete('account'); params.delete('form'); params.delete('tab')
    history.pushState(null, '', `${location.pathname}?${params.toString()}`)
  }
  useEffect(() => {
    const restoreSection = () => setSectionState(sectionInAddress() || 'business')
    window.addEventListener('popstate', restoreSection)
    return () => window.removeEventListener('popstate', restoreSection)
  }, [])
  const [message, setMessage] = useState('')
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [uploadingProduct, setUploadingProduct] = useState('')
  const [productImageError, setProductImageError] = useState<Record<string, string>>({})
  const [logoUploading, setLogoUploading] = useState(false)
  const [logoError, setLogoError] = useState('')
  const [coverUploading, setCoverUploading] = useState(false)
  const [coverError, setCoverError] = useState('')
  const [setupBusy, setSetupBusy] = useState(false)
  const [setupComplete, setSetupComplete] = useState<boolean | null>(null)
  // Nothing can be edited until the shop has loaded, so early taps are never lost.
  const section = openSection !== 'orders' && setupComplete !== true ? 'business' : openSection
  const openTab = openSection === 'preview' ? section : openSection
  const [designOpen, setDesignOpen] = useState(false)
  const [newProductId, setNewProductId] = useState('')
  const [storefrontExists, setStorefrontExists] = useState(false)
  const [setupError, setSetupError] = useState('')
  const [setupRetry, setSetupRetry] = useState(0)

  useEffect(() => {
    let active = true
    setSetupError('')
    loadStorefrontRecords().then(async ({ settings: profiles, products, flows, paymentAccounts }) => {
      if (!active) return
      setSetupComplete(true)
      setStorefrontExists(profiles.length > 0)
      if (!profiles.length) return
      const profile = profiles.find((item) => item.status === 'published') || profiles[0]
      const savedPayment = paymentAccounts.find((item) => item.name === profile.payment_account_id)
      const savedBank = kenyanBanks.find((item) => item.paybill === String(savedPayment?.number || ''))
      const savedPaybill = String(savedPayment?.account_type || '').toLowerCase() === 'paybill'
      const businessKind = profile.business_kind === 'bakery' || profile.business_kind === 'general' ? profile.business_kind : 'dairy'
      const loaded: Settings = {
        version: 1,
        business_name: String(profile.business_name || ''),
        slug: String(profile.storefront_slug || ''),
        contact_phone: String(profile.contact_phone || ''),
        contact_email: String(profile.contact_email || ''),
        business_kind: businessKind,
        primary_color: String(profile.brand_color || '#0F0F12'),
        look: storefrontLook(profile.look),
        heading_font: headingFont(profile.heading_font, profile.look),
        cover_image: typeof profile.cover_image === 'string' && profile.cover_image ? profile.cover_image : undefined,
        logo: typeof profile.logo === 'string' ? profile.logo : undefined,
        hero: { ...heroDefaults(businessKind), eyebrow: String(profile.hero_eyebrow || ''), title: String(profile.hero_title || ''), description: String(profile.hero_description || ''), action: String(profile.hero_action || '') },
        copy: { ...copyDefaults(businessKind), catalogue_eyebrow: String(profile.catalogue_eyebrow || copyDefaults(businessKind).catalogue_eyebrow), catalogue_title: String(profile.catalogue_title || copyDefaults(businessKind).catalogue_title), bag_title: String(profile.bag_title || 'YOUR BAG'), checkout_title: String(profile.checkout_title || 'Order details') },
        payment: { method: savedPaybill ? savedBank ? 'bank' : 'paybill' : 'till', bank_name: savedBank?.name || '', paybill: savedBank?.paybill || (savedPaybill ? String(savedPayment?.number || '') : ''), account_number: String(savedPayment?.account_reference || ''), till_number: String(savedPayment?.account_type || '').toLowerCase() === 'till' ? String(savedPayment?.number || '') : '', account_id: typeof profile.payment_account_id === 'string' ? profile.payment_account_id : undefined },
        products: products.filter((item) => item.status !== 'archived').map((item) => {
          const primary = typeof item.image === 'string' && item.image ? item.image : undefined
          const images = jsonArray<string>(item.images_json).filter((image) => typeof image === 'string' && Boolean(image))
          return { id: String(item.product_id || item.name), name: String(item.product_name || ''), description: String(item.description || ''), category: String(item.category || ''), brand: String(item.brand || ''), search_terms: String(item.search_terms || ''), image: primary || images[0], images: images.length ? images : primary ? [primary] : [], available: Boolean(item.available), packs: jsonArray<{ id?: string; label?: string; price?: string|number; available?: boolean }>(item.pack_sizes_json).map((pack) => ({ id: String(pack.id || ''), label: String(pack.label || ''), price: String(pack.price || '0'), available: Boolean(pack.available) })) }
        }),
        flows: flows.filter((item) => item.status !== 'archived').map((item) => ({ id: String(item.flow_id || item.name), type: item.flow_type === 'custom_request' ? 'custom_request' : 'product_order', title: String(item.title || ''), description: String(item.description || ''), confirmation: String(item.confirmation || ''), response_expectation: String(item.response_expectation || ''), enabled: item.status === 'published', fields: jsonArray<Field>(item.fields_json) })),
        published: profile.status === 'published',
      }
      setSavedSnapshot(JSON.stringify({ ...loaded, published: false }))
      if (import.meta.env.DEV) rememberDevStorefrontTenant(loaded.slug)
      setSettings(loaded); setKind(businessKind)
    }).catch((error: unknown) => {
      if (!active) return
      setSetupError(error instanceof Error ? error.message : 'Your shop could not load. Please try again.')
      if (!import.meta.env.DEV) return
      try {
        const saved = localStorage.getItem(key)
        if (saved) { const value = JSON.parse(saved) as Settings; value.hero = { ...heroDefaults(value.business_kind || 'dairy'), ...value.hero }; value.copy = { ...copyDefaults(value.business_kind || 'dairy'), ...value.copy }; value.look = storefrontLook(value.look); value.heading_font = headingFont(value.heading_font, value.look); value.payment ??= { method: 'till', bank_name: '', account_number: '', till_number: '' }; setSettings(value); setSavedSnapshot(JSON.stringify({ ...value, published: false })); setKind(value.business_kind) }
      } catch { setMessage('Your saved shop settings could not be read.') }
    })
    return () => { active = false }
  }, [setupRetry])

  const set = <K extends keyof Settings>(field: K, value: Settings[K]) => setSettings((old) => ({ ...old, [field]: value, published: false }))
  const draftSnapshot = JSON.stringify({ ...settings, published: false })
  const hasUnsavedChanges = savedSnapshot !== '' && savedSnapshot !== draftSnapshot
  const savedShop = useMemo(() => savedSnapshot ? JSON.parse(savedSnapshot) as Settings : null, [savedSnapshot])
  const quickChanges = savedShop && hasUnsavedChanges ? countQuickChanges(savedShop, { ...settings, published: false }) : null
  useEffect(() => {
    if (!hasUnsavedChanges) return
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warnBeforeLeaving)
    return () => window.removeEventListener('beforeunload', warnBeforeLeaving)
  }, [hasUnsavedChanges])
  const url = useMemo(() => import.meta.env.DEV
    ? `${location.origin}${storefrontTenantPrefix()}/shop/${settings.slug}`
    : `${location.protocol}//${settings.slug}.mradiafrica.com/`, [settings.slug])
  const displayedURL = url
  const previewStore = useMemo<StorefrontPreview>(() => ({ business_name: settings.business_name || 'Your business', business_kind: settings.business_kind, primary_color: settings.primary_color, look: settings.look, heading_font: settings.heading_font, cover_image: settings.cover_image, logo: settings.logo, contact_phone: settings.contact_phone, contact_email: settings.contact_email, hero: settings.hero, copy: settings.copy, products: settings.products.map((product) => ({ id: product.id, name: product.name, description: product.description, category: product.category, brand: product.brand, search_terms: product.search_terms, image: product.images?.[0] || product.image, images: product.images?.length ? product.images : product.image ? [product.image] : [], packs: product.packs.map((pack) => ({ ...pack, price: Number(pack.price) || 0, available: pack.available && product.available })) })), flows: settings.flows.filter((flow) => flow.enabled).map((flow) => ({ ...flow, version: 1 })) }), [settings])
  const createFlow = (type: Flow['type'], stay = false) => {
    const flow: Flow = type === 'product_order'
      ? { id: `flow-${Date.now()}`, type, title: 'Product order', description: 'Choose your products and tell us how to get them to you.', confirmation: 'Your order has been received.', enabled: true, fields: [{ id: 'contact_name', label: 'Your name', type: 'text', required: true }, { id: 'contact_phone', label: 'Phone number', type: 'text', required: true }, { id: 'delivery_method', label: 'Pickup or delivery', type: 'select', required: true, options: ['Pickup', 'Delivery'] }, { id: 'address', label: 'Delivery address', type: 'text', required: true, visible_when: { field_id: 'delivery_method', equals: 'Delivery' } }] }
      : { id: `flow-${Date.now()}`, type, title: 'Customer request', description: 'Tell us what you need. We’ll review your request and get back to you.', confirmation: 'Your request has been sent for review.', response_expectation: 'Within 2 business days', enabled: true, fields: [{ id: 'details', label: 'What do you need?', type: 'textarea', required: true }, { id: 'event_date', label: 'Date needed', type: 'date', required: false }, { id: 'contact_name', label: 'Your name', type: 'text', required: true }, { id: 'contact_phone', label: 'Phone number', type: 'text', required: true }] }
    setSettings((old) => ({ ...old, published: false, flows: [...old.flows, flow] }))
    if (stay) return
    setEditingFlowId(flow.id)
    setEditingFieldId(null)
    setSection('flows')
  }

  const updateProduct = (id: string, change: Partial<Product>) => setSettings((old) => ({ ...old, published: false, products: old.products.map((product) => product.id === id ? { ...product, ...change } : product) }))
  const chooseProductImages = async (id: string, files?: FileList | File[]) => {
    const selected = Array.from(files || [])
    if (!selected.length) return
    setProductImageError((old) => ({ ...old, [id]: '' }))
    setUploadingProduct(id)
    try {
      const product = settings.products.find((item) => item.id === id)
      const images = [...(product?.images?.length ? product.images : product?.image ? [product.image] : [])]
      for (const file of selected) {
        const uploaded = await uploadStorefrontImage(file)
        images.push(uploaded.path)
        updateProduct(id, { image: images[0], images: [...images] })
      }
    } catch (error) {
      setProductImageError((old) => ({ ...old, [id]: error instanceof Error ? error.message : 'Image upload failed. Please retry.' }))
    } finally { setUploadingProduct('') }
  }
  const removeProductImage = (id: string, imageIndex: number) => {
    const product = settings.products.find((item) => item.id === id)
    const current = product?.images?.length ? product.images : product?.image ? [product.image] : []
    const images = current.filter((_, index) => index !== imageIndex)
    updateProduct(id, { image: images[0] || '', images })
  }
  const makeProductImagePrimary = (id: string, imageIndex: number) => {
    const product = settings.products.find((item) => item.id === id)
    const images = [...(product?.images?.length ? product.images : product?.image ? [product.image] : [])]
    if (imageIndex < 0 || imageIndex >= images.length) return
    const [image] = images.splice(imageIndex, 1)
    images.unshift(image)
    updateProduct(id, { image: images[0], images })
  }
  const chooseLogo = async (file?: File) => {
    if (!file) return
    setLogoError(''); setLogoUploading(true)
    try { const uploaded = await uploadStorefrontImage(file); set('logo', uploaded.path) }
    catch (error) { setLogoError(error instanceof Error ? error.message : 'Logo upload failed. Please retry.') }
    finally { setLogoUploading(false) }
  }
  const chooseCover = async (file?: File) => {
    if (!file) return
    setCoverError(''); setCoverUploading(true)
    try { const uploaded = await uploadStorefrontImage(file); set('cover_image', uploaded.path) }
    catch (error) { setCoverError(error instanceof Error ? error.message : 'Cover photo upload failed. Please retry.') }
    finally { setCoverUploading(false) }
  }
  // Edits made on the preview. Each entry is the shop before one change; typing in one place is one change.
  const settingsRef = useRef(settings)
  settingsRef.current = settings
  const [undoSteps, setUndoSteps] = useState<Settings[]>([])
  const lastEdit = useRef('')
  const [uploadingImage, setUploadingImage] = useState('')
  useEffect(() => { setUndoSteps([]); lastEdit.current = ''; setNewProductId('') }, [section, editingProductId])
  const editShop = (kind: string, change: (shop: Settings) => Settings) => {
    const current = settingsRef.current
    const next = change(current)
    if (next === current) return
    if (lastEdit.current !== kind) { setUndoSteps((steps) => [...steps.slice(-49), current]); lastEdit.current = kind }
    settingsRef.current = { ...next, published: false }
    setSettings(settingsRef.current)
    setMessage('')
  }
  // One click is one undo step, even when the same control is used twice.
  const editOnce = (kind: string, change: (shop: Settings) => Settings) => { lastEdit.current = ''; editShop(kind, change); lastEdit.current = '' }
  const undoEdit = () => {
    const previous = undoSteps.at(-1)
    if (!previous) return
    lastEdit.current = ''
    settingsRef.current = previous
    setSettings(previous)
    setUndoSteps((steps) => steps.slice(0, -1))
  }
  const editImage = async (target: ShopImageTarget, file: File) => {
    setMessage(''); setUploadingImage(target)
    try { const uploaded = await uploadStorefrontImage(file); lastEdit.current = ''; editShop(`image:${target}`, (shop) => applyShopImage(shop, target, uploaded.path)); lastEdit.current = '' }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Image upload failed. Please retry.') }
    finally { setUploadingImage('') }
  }
  const previewEditor: StorefrontEditor = {
    uploading: uploadingImage,
    onTextStart: () => { lastEdit.current = '' },
    onText: (path, value) => editShop(`text:${path}`, (shop) => applyShopText(shop, path, value)),
    onImage: (target, file) => void editImage(target, file),
    packPrice: (productId, packId) => settings.products.find((product) => product.id === productId)?.packs.find((pack) => pack.id === packId)?.price || '',
    onPack: (productId, packId, change) => editShop(`pack:${productId}:${packId}`, (shop) => applyShopPack(shop, productId, packId, change)),
    isAvailable: (productId) => settings.products.some((product) => product.id === productId && productInStock(product)),
    onAvailable: (productId, available) => editOnce('stock', (shop) => ({ ...shop, products: shop.products.map((product) => product.id === productId ? setProductStock(product, available) : product) })),
    onMore: (productId) => { setSection('products'); setEditingProductId(productId) },
    onAdd: () => {
      const id = `product-${Date.now()}`
      editOnce('add', (shop) => ({ ...shop, products: [...shop.products, { id, name: '', description: '', available: true, packs: [{ id: `pack-${Date.now()}`, label: '1 item', price: '', available: true }] }] }))
      setNewProductId(id)
    },
    newProductId,
  }
  const updatePack = (productId: string, packId: string, change: Partial<Pack>) => setSettings((old) => ({ ...old, published: false, products: old.products.map((product) => product.id === productId ? { ...product, packs: product.packs.map((pack) => pack.id === packId ? { ...pack, ...change } : pack) } : product) }))
  const updateFlow = (id: string, change: Partial<Flow>) => setSettings((old) => ({ ...old, published: false, flows: old.flows.map((flow) => flow.id === id ? { ...flow, ...change } : flow) }))
  const moveField = (flowId: string, fieldId: string, direction: -1 | 1) => setSettings((old) => ({ ...old, published: false, flows: old.flows.map((flow) => {
    if (flow.id !== flowId) return flow
    const index = flow.fields.findIndex((field) => field.id === fieldId)
    const destination = index + direction
    if (index < 0 || destination < 0 || destination >= flow.fields.length) return flow
    const fields = [...flow.fields]
    ;[fields[index], fields[destination]] = [fields[destination], fields[index]]
    return { ...flow, fields }
  }) }))
  const addQuestion = (flow: Flow) => {
    const field: Field = { id: `field-${Date.now()}`, label: 'New question', type: 'text', required: false }
    updateFlow(flow.id, { fields: [...flow.fields, field] })
    setEditingFieldId(field.id)
  }
  const setupStorefront = async () => {
    setSetupBusy(true); setMessage('')
    try { await ensureStorefrontDocTypes(); setSetupError(''); setSetupComplete(true); setMessage('Your shop is ready. Add your details below.') }
    catch (error) { setSetupComplete(null); setSetupError(error instanceof Error ? error.message : 'Your shop could not be set up. Please try again.') }
    finally { setSetupBusy(false) }
  }
  const updateField = (flowId: string, fieldId: string, change: Partial<Field>) => setSettings((old) => ({ ...old, published: false, flows: old.flows.map((flow) => flow.id === flowId ? { ...flow, fields: flow.fields.map((field) => field.id === fieldId ? { ...field, ...change } : field) } : flow) }))
  const publish = async () => {
    setMessage('')
    const payload = { ...settings, slug: safeSlug(settings.slug), version: 1 as const }
      if (!payload.business_name.trim() || !payload.slug) {
      setMessage('Add your business name and shop web address first.')
      setSection('business')
      return
    }
    if (!payload.flows.some((flow) => flow.enabled)) {
      setMessage('Turn on at least one order form so customers can order.')
      setSection('flows')
      return
    }
    if (payload.flows.some((flow) => flow.enabled && flow.fields.length === 0)) {
      setMessage('Add at least one question to each order form that is on.')
      setSection('flows')
      return
    }
    const requestWithoutExpectation = payload.flows.find((flow) => flow.enabled && flow.type === 'custom_request' && !flow.response_expectation?.trim())
    if (requestWithoutExpectation) {
      setMessage('Say when you will reply, so customers know what to expect.')
      setSection('flows')
      return
    }
    if (payload.flows.some((flow) => flow.enabled) && !payload.contact_phone.trim() && !payload.contact_email.trim()) {
      setMessage('Add a public phone number or email so customers can follow up on orders and requests.')
      setSection('business')
      return
    }
    if (payload.payment.method === 'bank' && (!payload.payment.bank_name || !payload.payment.account_number.trim())) {
      setMessage('Choose your bank and enter your account number under “How should customers pay?”.')
      setSection('business')
      return
    }
    if (payload.payment.method === 'paybill' && (!payload.payment.paybill?.trim() || !payload.payment.account_number.trim())) {
      setMessage('Enter your Paybill and account number under “How should customers pay?”.')
      setSection('business')
      return
    }
    if (payload.payment.method === 'till' && !payload.payment.till_number.trim()) {
      setMessage('Enter your Till number under “How should customers pay?”.')
      setSection('business')
      return
    }
    const unnamed = payload.products.find((product) => !product.name.trim())
    if (unnamed) { setMessage('Give your new product a name, or press Undo to remove it.'); return }
    const unpriced = payload.products.find((product) => product.packs.some((pack) => !pack.price.trim()))
    if (unpriced) { setMessage(`Set a price for ${unpriced.name} first.`); return }
    if (payload.products.some((product) => !product.name.trim() || !product.packs.length || product.packs.some((pack) => !pack.label.trim() || !Number.isFinite(Number(pack.price)) || Number(pack.price) < 0))) {
      setMessage('Check that every product has a name, a size and a price.')
      return
    }
    // A running shop may sell out completely; only a new shop needs something to sell.
    if (!storefrontExists && payload.flows.some((flow) => flow.enabled && flow.type === 'product_order') && !payload.products.some((product) => product.available && product.packs.some((pack) => pack.available))) {
      setMessage('Add at least one product that is in stock.')
      return
    }
    setBusy(true)
    try {
      const paymentAccountID = await publishStorefrontRecords(payload)
      if (!import.meta.env.DEV) {
        const tenantID = currentTenantID()
        if (!tenantID) throw new Error('Workspace identity was not available. Sign in again and retry publishing.')
        const response = await fetch('/api/cloud/storefront/domain', {
          method: 'PUT',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ site_id: tenantID, slug: payload.slug }),
        })
        const result = await response.json().catch(() => ({})) as { message?: string }
        if (!response.ok) throw new Error(result.message || 'Your shop was saved, but its web address could not be connected. Please try again.')
      }
      if (import.meta.env.DEV) rememberDevStorefrontTenant(payload.slug)
      const saved = { ...payload, payment: { ...payload.payment, account_id: paymentAccountID }, published: true }
      if (import.meta.env.DEV) localStorage.setItem(key, JSON.stringify(saved))
      setStorefrontExists(true)
      setSettings(saved)
      setSavedSnapshot(JSON.stringify({ ...saved, published: false }))
      setUndoSteps([]); lastEdit.current = ''
      setMessage('Saved. Customers can see it now.')
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Your changes could not be saved. Please try again.') }
    finally { setBusy(false) }
  }
  const copyURL = async () => { try { await navigator.clipboard.writeText(displayedURL); setCopied(true); window.setTimeout(() => setCopied(false), 1600) } catch { setMessage('Copy was unavailable. Select and copy your shop link.') } }

  return <div className="store-workspace">
    {!editingProductId && !editingFlowId && <section className={`editor-heading${section === 'preview' ? ' is-shop' : ''}`}>
      {setupComplete === true && section !== 'preview' && section !== 'orders' && section !== 'customers' && <aside className="store-try-preview" aria-label="Preview editor"><MousePointerClick size={20} aria-hidden="true"/><p><b>Prefer to edit on the shop itself?</b> Click any words, price or photo to change it.</p><button type="button" onClick={() => setSection('preview')}>Try in preview editor</button></aside>}
      <div className="heading-row"><div><h1>{section === 'preview' ? 'Preview editor' : 'My shop'}</h1></div>{section === 'preview' && <button type="button" className="secondary store-preview-action" onClick={() => setSection(lastForm.current)}><ArrowLeft size={15}/> Back to forms</button>}</div>
      {section !== 'preview' && <nav className="store-workspace-tabs" aria-label="My shop">{([['business', 'Shop details'], ['products', setupComplete === true ? `Products · ${settings.products.length}` : 'Products'], ['flows', 'Order questions'], ['orders', 'Orders'], ['customers', 'Customers']] as const).map(([item, label]) => <button key={item} disabled={setupComplete !== true} className={openTab === item ? 'active' : ''} aria-current={openTab === item ? 'page' : undefined} onClick={() => setSection(item)}>{label}</button>)}</nav>}
    </section>}
    {section === 'business' && <div className="store-workspace-panel">{setupComplete === null && (setupError ? <div className="store-setup-step" role="alert"><div><h2>Couldn’t load your shop</h2><p className="store-workspace-help">{setupError}</p></div><button className="secondary" disabled={setupBusy} onClick={() => { setSetupError(''); setSetupRetry((value) => value + 1) }}>Try again</button></div> : <div className="store-loading-skeleton" role="status" aria-label="Loading your shop"><span/><span/><span/><span/></div>)}{setupComplete === false && <div className="store-setup-step"><span className="store-setup-step-number">1</span><div><h2>Set up your shop</h2><p className="store-workspace-help">This takes one click. Then add your products.</p></div><button className="primary" disabled={setupBusy} onClick={() => void setupStorefront()}>{setupBusy ? 'Setting up…' : 'Set up my shop'}</button></div>}{setupComplete === true && <><h2>Shop details</h2><p className="store-workspace-help">Your shop’s name, web address, contacts and how you get paid.</p><label>Business name<input placeholder="My Business" value={settings.business_name} onChange={(event) => set('business_name', event.target.value)}/></label><label>Shop web address<div className="store-slug-field"><input placeholder="my-business" value={settings.slug} onChange={(event) => set('slug', safeSlug(event.target.value))}/><span>.mradiafrica.com</span></div></label><label>Public phone number<input type="tel" autoComplete="tel" placeholder="+254 7…" value={settings.contact_phone} onChange={(event) => set('contact_phone', event.target.value)}/></label><label>Public email<input type="email" autoComplete="email" placeholder="you@business.com" value={settings.contact_email} onChange={(event) => set('contact_email', event.target.value)}/><small>Add at least one public contact so customers can ask about an order or request.</small></label><div className="store-logo-field"><span>Business logo</span>{settings.logo && <img src={storefrontImageUrl(settings.logo)} alt="Business logo preview"/>}<label className="store-image-picker"><ImagePlus size={15}/>{logoUploading ? 'Uploading logo…' : settings.logo ? 'Replace logo' : 'Add logo'}<input type="file" accept="image/jpeg,image/png,image/webp" aria-label="Business logo" disabled={logoUploading} onChange={(event) => { void chooseLogo(event.target.files?.[0]); event.currentTarget.value = '' }}/></label><small>JPEG, PNG, WebP · up to 8 MB</small></div>{logoError && <p className="store-image-error" role="alert">{logoError}</p>}<details className="store-hero-editor store-look"><summary><span>Shop look</span><small>{storefrontLook(settings.look).replace(/^./, (letter) => letter.toUpperCase())} · {headingFont(settings.heading_font, settings.look) === 'classic' ? 'Classic' : 'Modern'}</small></summary><div className="store-look-heading"><button type="button" className="text-button" disabled={settings.look === 'clean' && settings.heading_font === 'modern' && settings.primary_color.toUpperCase() === defaultBrandColor} onClick={() => setSettings((old) => ({ ...old, published: false, look: 'clean', heading_font: 'modern', primary_color: defaultBrandColor }))}>Reset to default</button></div>
          <div className="store-look-options" role="radiogroup" aria-label="Shop look">{storefrontLooks.map((look) => <label key={look.id} className={settings.look === look.id ? 'selected' : ''}><input type="radio" name="store-look" checked={settings.look === look.id} onChange={() => setSettings((old) => ({ ...applyLook(old, look.id), published: false }))}/><i className={`store-look-sample is-${look.id}`} style={{ '--sample-brand': settings.primary_color } as React.CSSProperties} aria-hidden="true"><i/><i/></i><b>{look.name}</b><small>{look.description}</small></label>)}</div>
          <div className="store-heading-font"><span id="store-heading-font">Heading font</span><FontChoices labelledBy="store-heading-font" value={settings.heading_font} onPick={(font) => set('heading_font', font)}/></div>
          <div className="store-color"><span>Shop colour</span><ColourChoices value={settings.primary_color} onPick={(color) => set('primary_color', color)} onChange={(color) => set('primary_color', color)}/></div>
          <div className="store-logo-field store-cover-field"><span>Cover photo</span>{settings.cover_image && <img src={storefrontImageUrl(settings.cover_image)} alt="Cover photo preview"/>}<div><label className="store-image-picker"><ImagePlus size={15}/>{coverUploading ? 'Uploading photo…' : settings.cover_image ? 'Replace photo' : 'Add cover photo'}<input type="file" accept="image/jpeg,image/png,image/webp" aria-label="Cover photo" disabled={coverUploading} onChange={(event) => { void chooseCover(event.target.files?.[0]); event.currentTarget.value = '' }}/></label>{settings.cover_image && <button type="button" className="text-button" onClick={() => set('cover_image', undefined)}>Remove</button>}</div><small>Shown at the top of your shop instead of the icon. A wide photo works best.</small></div>{coverError && <p className="store-image-error" role="alert">{coverError}</p>}</details><details className="store-hero-editor store-payment-setup">
          <summary><span>How should customers pay?</span><small>{settings.payment.method === 'bank' ? settings.payment.bank_name || 'Bank account' : settings.payment.method === 'paybill' ? 'My Paybill' : 'Till number'}</small></summary>
          <p className="store-workspace-help">Choose where you receive payments. You can change this later.</p>
          <div className="store-payment-options" role="radiogroup" aria-label="Payment destination">
            <label><input type="radio" name="store-payment-method" checked={settings.payment.method === 'bank'} onChange={() => setSettings((old) => ({ ...old, published: false, payment: { ...old.payment, method: 'bank', till_number: '' } }))}/><span><b>Bank account</b><small>Use your bank’s M-Pesa Paybill.</small></span></label>
            <label><input type="radio" name="store-payment-method" checked={settings.payment.method === 'paybill'} onChange={() => setSettings((old) => ({ ...old, published: false, payment: { ...old.payment, method: 'paybill', bank_name: '', till_number: '' } }))}/><span><b>My Paybill</b><small>Use a Paybill registered to your business.</small></span></label>
            <label><input type="radio" name="store-payment-method" checked={settings.payment.method === 'till'} onChange={() => setSettings((old) => ({ ...old, published: false, payment: { ...old.payment, method: 'till', bank_name: '', account_number: '' } }))}/><span><b>Till number</b><small>Customers pay to your M-Pesa Till.</small></span></label>
          </div>
          {settings.payment.method === 'bank' ? <div className="store-payment-details">
            <label>Bank<BankPicker value={settings.payment.bank_name} onChange={(bankName) => { const bank = kenyanBanks.find((item) => item.name === bankName); setSettings((old) => ({ ...old, published: false, payment: { ...old.payment, bank_name: bankName, paybill: bank?.paybill } })) }}/></label>
            <label>Paybill number<input value={settings.payment.paybill || ''} readOnly placeholder="Choose a bank first"/></label>
            <label>Bank account number<input inputMode="text" autoComplete="off" value={settings.payment.account_number} onChange={(event) => setSettings((old) => ({ ...old, published: false, payment: { ...old.payment, account_number: event.target.value } }))} placeholder="Enter the account number"/></label>
          </div> : settings.payment.method === 'paybill' ? <div className="store-payment-details">
            <label>Paybill number<input inputMode="numeric" autoComplete="off" value={settings.payment.paybill || ''} onChange={(event) => setSettings((old) => ({ ...old, published: false, payment: { ...old.payment, paybill: event.target.value } }))} placeholder="Enter your Paybill number"/></label>
            <label>Account number<input autoComplete="off" value={settings.payment.account_number} onChange={(event) => setSettings((old) => ({ ...old, published: false, payment: { ...old.payment, account_number: event.target.value } }))} placeholder="What customers should enter"/></label>
          </div> : <div className="store-payment-details">
            <label>Till number<input inputMode="numeric" autoComplete="off" value={settings.payment.till_number} onChange={(event) => setSettings((old) => ({ ...old, published: false, payment: { ...old.payment, till_number: event.target.value } }))} placeholder="Enter your Till number"/></label>
          </div>}
          <p className="store-payment-private">Customers can pay using these details. M-Pesa prompts must be enabled for your number.</p>
        </details>{!storefrontExists && <div className="store-business-kind"><p>What do you sell?</p>{(['dairy','bakery','general'] as const).map((item) => <button className={kind === item ? 'selected' : ''} key={item} onClick={() => { setKind(item); const defaults = item === 'general' ? { ...starter('dairy'), business_name: '', slug: '', business_kind: 'general' as const, hero: heroDefaults('general'), copy: copyDefaults('general'), products: [], flows: [] } : starter(item); setSettings((old) => ({ ...old, business_kind: item, business_name: defaults.business_name, slug: defaults.slug, hero: defaults.hero, copy: defaults.copy, products: defaults.products, flows: defaults.flows, published: false })) }}>{item === 'dairy' ? 'Dairy' : item === 'bakery' ? 'Bakery' : 'Start from scratch'}</button>)}</div>}<details className="store-hero-editor"><summary>Words at the top of your shop</summary><p className="store-workspace-help">You can also change these words in the preview editor.</p><label>Main headline<textarea rows={2} value={settings.hero.title} maxLength={100} onChange={(event) => setSettings((old) => ({ ...old, published: false, hero: { ...old.hero, title: event.target.value } }))}/></label><label>Description<textarea rows={3} value={settings.hero.description} maxLength={240} onChange={(event) => setSettings((old) => ({ ...old, published: false, hero: { ...old.hero, description: event.target.value } }))}/></label><label>Button label<input value={settings.hero.action} maxLength={32} onChange={(event) => setSettings((old) => ({ ...old, published: false, hero: { ...old.hero, action: event.target.value } }))}/></label></details><details className="store-hero-editor"><summary>Shop and checkout labels</summary><p className="store-workspace-help">These labels appear beside your products and in the customer bag.</p><label>Title above products<input value={settings.copy.catalogue_title} maxLength={80} onChange={(event) => setSettings((old) => ({ ...old, published: false, copy: { ...old.copy, catalogue_title: event.target.value } }))}/></label><label>Bag heading<input value={settings.copy.bag_title} maxLength={60} onChange={(event) => setSettings((old) => ({ ...old, published: false, copy: { ...old.copy, bag_title: event.target.value } }))}/></label><label>Checkout title<input value={settings.copy.checkout_title} maxLength={80} onChange={(event) => setSettings((old) => ({ ...old, published: false, copy: { ...old.copy, checkout_title: event.target.value } }))}/></label></details></>}</div>}
    {section === 'products' && <section className="store-products-view" aria-label="Products">
      {!editingProductId ? <>
        <div className="store-products-heading"><div><h2>Your products</h2><p>{settings.products.length} {settings.products.length === 1 ? 'product' : 'products'}</p></div><button className="secondary" onClick={() => { const id = `product-${Date.now()}`; setSettings((old) => ({ ...old, published: false, products: [...old.products, { id, name: '', description: '', available: true, packs: [{ id: `pack-${Date.now()}`, label: '', price: '', available: true }] }] })); setEditingProductId(id) }}><Plus size={16}/> Add product</button></div>
        {settings.products.length ? <ul className="store-quick-list" inert={busy}>{settings.products.map((product) => <QuickProductRow key={product.id} product={product} editor={previewEditor} onOpen={() => setEditingProductId(product.id)}
          image={product.images?.[0] || product.image ? <img src={storefrontImageUrl(product.images?.[0] || product.image || '')} alt=""/> : <span className="store-product-placeholder"><Package size={20} aria-hidden="true"/></span>}
          savedPrice={(packId) => savedShop?.products.find((item) => item.id === product.id)?.packs.find((pack) => pack.id === packId)?.price}/>)}</ul> : <div className="store-products-empty"><Package size={22}/><h3>No products yet</h3><p>Add the first thing you sell.</p><button className="secondary" onClick={() => { const id = `product-${Date.now()}`; setSettings((old) => ({ ...old, published: false, products: [...old.products, { id, name: '', description: '', available: true, packs: [{ id: `pack-${Date.now()}`, label: '', price: '', available: true }] }] })); setEditingProductId(id) }}><Plus size={16}/> Add product</button></div>}
      </> : (() => {
        const product = settings.products.find((item) => item.id === editingProductId)
        if (!product) return <div className="store-products-empty"><h3>Product not found</h3><button className="secondary" onClick={() => setEditingProductId(null)}>Back to products</button></div>
        return <div className="store-product-edit-view">
          <button className="store-product-back" onClick={() => setEditingProductId(null)}>← <span>Back to products</span></button>
          <div className="store-product-edit-heading"><div><h2>{product.name || 'New product'}</h2><p>Edit product details and prices.</p></div><label className="store-availability"><input type="checkbox" checked={product.available} onChange={(event) => updateProduct(product.id, { available: event.target.checked })}/> In stock</label></div>
          <p className="store-product-availability-note">{product.available ? 'Customers can order this product.' : 'Customers still see this product, marked as sold out.'}</p>
          <div className="store-product-image-first"><div className="store-product-gallery-editor">{(product.images?.length ? product.images : product.image ? [product.image] : []).map((image, index) => <div className={`store-product-photo${index === 0 ? ' is-primary' : ''}`} key={`${image}-${index}`}><img src={storefrontImageUrl(image)} alt={`${product.name || 'Product'} photo ${index + 1}`}/><span>{index === 0 ? 'Main photo' : `Photo ${index + 1}`}</span>{index > 0 && <button type="button" className="store-product-photo-action" onClick={() => makeProductImagePrimary(product.id, index)}>Make main</button>}<button type="button" className="store-product-photo-remove" aria-label={`Remove photo ${index + 1}`} onClick={() => removeProductImage(product.id, index)}><Trash2 size={14}/></button></div>)}</div><label className="store-image-picker"><ImagePlus size={16}/>{uploadingProduct === product.id ? 'Uploading photos…' : 'Add photos'}<input type="file" accept="image/jpeg,image/png,image/webp" multiple aria-label="Add product photos" disabled={uploadingProduct === product.id} onChange={(event) => { void chooseProductImages(product.id, event.target.files || undefined); event.currentTarget.value = '' }}/></label><small>JPEG, PNG or WebP · up to 8 MB each</small></div>
          {productImageError[product.id] && <p className="store-image-error" role="alert">{productImageError[product.id]}</p>}
          <label className="store-product-field">Product name<input value={product.name} onChange={(event) => updateProduct(product.id, { name: event.target.value })}/></label>
          <label className="store-product-field">Description<textarea rows={3} value={product.description} onChange={(event) => updateProduct(product.id, { description: event.target.value })}/></label>
          <section className="store-product-packs"><div className="store-product-subheading"><h3>Variations and prices</h3><button className="text-button" onClick={() => updateProduct(product.id, { packs: [...product.packs, { id: `pack-${Date.now()}`, label: '', price: '', available: true }] })}><Plus size={15}/> Add size</button></div>
            {product.packs.map((pack, index) => <div className="store-pack-block" key={pack.id}><div className="store-pack-block-heading"><b>Size {index + 1}</b><button type="button" className="store-pack-remove" disabled={product.packs.length <= 1} onClick={() => updateProduct(product.id, { packs: product.packs.filter((item) => item.id !== pack.id) })}><Trash2 size={15}/> Remove</button></div><label>Size<input value={pack.label} onChange={(event) => updatePack(product.id, pack.id, { label: event.target.value })}/></label><label>Price (KSh)<input inputMode="decimal" value={pack.price} onChange={(event) => updatePack(product.id, pack.id, { price: event.target.value })}/></label></div>)}
          </section>
          <label className="store-product-field">Category<input value={product.category || ''} onChange={(event) => updateProduct(product.id, { category: event.target.value })}/><small>Products in the same category appear together in your shop.</small></label>
          <details className="store-product-more"><summary>More details</summary><label className="store-product-field">Brand<input value={product.brand || ''} onChange={(event) => updateProduct(product.id, { brand: event.target.value })}/></label><label className="store-product-field">Search terms<input placeholder="Words customers may use, separated by commas" value={product.search_terms || ''} onChange={(event) => updateProduct(product.id, { search_terms: event.target.value })}/><small>Add common names, spellings, brands or bundle wording customers search for.</small></label></details>
          <div className="store-product-danger-zone"><button className="store-product-delete" onClick={() => setPendingConfirm({ title: 'Delete product?', description: `Delete “${product.name || 'this product'}” from your shop? Customers see the change after you press Save changes.`, confirmLabel: 'Delete product', onConfirm: () => { setSettings((old) => ({ ...old, published: false, products: old.products.filter((item) => item.id !== product.id) })); setEditingProductId(null) } })}><Trash2 size={15}/> Delete product</button></div>
        </div>
      })()}
    </section>}
    {section === 'flows' && <section className="store-flows-view" aria-label="Order questions">
      {!editingFlowId ? <>
        <div className="store-flows-heading"><div><h2>Order questions</h2><p>What customers answer when they order or ask for something.</p></div><details className="store-add-flow"><summary><Plus size={16}/> Add order form</summary><div className="store-add-flow-options"><button onClick={() => createFlow('product_order')}><b>Product order</b><small>Customers choose products and place an order.</small></button><button onClick={() => createFlow('custom_request')}><b>Customer request</b><small>Customers explain what they need; you follow up.</small></button></div></details></div>
        {settings.flows.length === 0 ? <div className="store-flows-empty"><ClipboardList size={22}/><h3>No order form yet</h3><p>Add one so customers can order or send a request.</p></div> : <div className="store-flow-list">{settings.flows.map((flow) => <button type="button" className="store-flow-row" key={flow.id} onClick={() => { setEditingFlowId(flow.id); setEditingFieldId(null) }}><span className="store-flow-row-copy"><b>{flow.title || 'Untitled form'}</b><small>{flow.type === 'product_order' ? 'Product order' : 'Customer request'} · {flow.fields.length} {flow.fields.length === 1 ? 'question' : 'questions'} · {flow.enabled ? 'On' : 'Off'}</small></span><ChevronRight size={18}/></button>)}</div>}
      </> : (() => {
        const flow = settings.flows.find((item) => item.id === editingFlowId)
        if (!flow) return <div className="store-flows-empty"><h3>Form not found</h3><button className="store-flow-back" onClick={() => setEditingFlowId(null)}>Back to order questions</button></div>
        const selectedField = flow.fields.find((field) => field.id === editingFieldId)
        const conditionSource = selectedField?.visible_when ? flow.fields.find((field) => field.id === selectedField.visible_when?.field_id) : undefined
        const removeFlow = () => {
          setPendingConfirm({ title: 'Delete order form?', description: `Delete “${flow.title || 'this form'}”? You can save the change with Save changes.`, confirmLabel: 'Delete form', onConfirm: () => {
            setSettings((old) => ({ ...old, published: false, flows: old.flows.filter((item) => item.id !== flow.id) }))
            setEditingFlowId(null)
            setEditingFieldId(null)
          } })
        }
        const removeQuestion = (field: Field) => {
          setPendingConfirm({ title: 'Delete question?', description: `Delete “${field.label || 'this question'}” from this form?`, confirmLabel: 'Delete question', onConfirm: () => {
            updateFlow(flow.id, { fields: flow.fields.filter((item) => item.id !== field.id) })
            setEditingFieldId(null)
          } })
        }
        return <div className="store-flow-detail">
          <button className="store-flow-back" onClick={() => { setEditingFlowId(null); setEditingFieldId(null) }}>← <span>Back to order questions</span></button>
          <div className="store-flow-detail-heading"><div><p className="eyebrow">{flow.type === 'product_order' ? 'PRODUCT ORDER' : 'CUSTOMER REQUEST'}</p><label>Name<input value={flow.title} onChange={(event) => updateFlow(flow.id, { title: event.target.value })}/></label></div><details className="store-item-menu"><summary aria-label="Form actions"><MoreHorizontal size={20}/></summary><div><button className="is-danger" onClick={removeFlow}>Delete form</button></div></details></div>
          <label className="store-flow-live-toggle"><input type="checkbox" checked={flow.enabled} onChange={(event) => updateFlow(flow.id, { enabled: event.target.checked })}/><span className="store-flow-live-switch" aria-hidden="true"/><b>{flow.enabled ? 'On' : 'Off'}</b></label>
          <label className="store-flow-edit-field">Customer instructions<textarea value={flow.description} onChange={(event) => updateFlow(flow.id, { description: event.target.value })}/></label>
          <label className="store-flow-edit-field">Confirmation shown after submission<textarea value={flow.confirmation} maxLength={240} onChange={(event) => updateFlow(flow.id, { confirmation: event.target.value })}/></label>
          {flow.type === 'custom_request' && <label className="store-flow-edit-field">Reply expectation<input value={flow.response_expectation || ''} placeholder="Within 2 business days" onChange={(event) => updateFlow(flow.id, { response_expectation: event.target.value })}/><small>This tells customers when to expect a reply.</small></label>}
          <section className="store-flow-questions"><div className="store-flow-questions-heading"><h3>Customer questions</h3>{!selectedField && <button className="text-button" onClick={() => addQuestion(flow)}><Plus size={15}/> Add question</button>}</div>
            {!selectedField ? flow.fields.length ? <div className="store-flow-question-list">{flow.fields.map((field, index) => {
              const source = field.visible_when ? flow.fields.find((item) => item.id === field.visible_when?.field_id) : undefined
              const condition = source ? `Show when ${source.label} is ${field.visible_when?.equals}` : ''
              return <div className="store-flow-question-row" key={field.id}><button type="button" className="store-flow-question-open" onClick={() => setEditingFieldId(field.id)}><b>{field.label || 'Untitled question'}</b><small>{field.type === 'text' ? 'Short text' : field.type === 'email' ? 'Email address' : field.type === 'textarea' ? 'Long text' : field.type === 'select' ? `Choice · ${(field.options || []).join(', ') || 'No choices yet'}` : field.type === 'date' ? 'Date' : 'Time'} · {field.required ? 'Required' : 'Optional'}</small>{condition && <small>{condition}</small>}</button><div className="store-question-order-actions"><button type="button" aria-label={`Move ${field.label} up`} title="Move up" disabled={index === 0} onClick={() => moveField(flow.id, field.id, -1)}><ArrowUp size={16}/></button><button type="button" aria-label={`Move ${field.label} down`} title="Move down" disabled={index === flow.fields.length - 1} onClick={() => moveField(flow.id, field.id, 1)}><ArrowDown size={16}/></button><details className="store-item-menu"><summary aria-label={`Actions for ${field.label}`}><MoreHorizontal size={20}/></summary><div><button className="is-danger" onClick={() => removeQuestion(field)}>Delete question</button></div></details></div></div>
          })}</div> : <div className="store-flows-empty"><p>No customer questions yet.</p><button className="secondary" onClick={() => addQuestion(flow)}><Plus size={15}/> Add question</button></div> : <div className="store-question-detail"><button className="store-flow-back" onClick={() => setEditingFieldId(null)}>← <span>Back to questions</span></button><label className="store-flow-edit-field">Question text<input value={selectedField.label} onChange={(event) => updateField(flow.id, selectedField.id, { label: event.target.value })}/></label><label className="store-flow-edit-field">Answer type<select value={selectedField.type} onChange={(event) => { const type = event.target.value as FieldType; updateField(flow.id, selectedField.id, { type, options: type === 'select' ? selectedField.options || ['Option 1', 'Option 2'] : undefined }) }}><option value="text">Short text</option><option value="email">Email address</option><option value="textarea">Long text</option><option value="date">Date</option><option value="time">Time</option><option value="select">Choice</option></select></label><label className="store-question-required"><input type="checkbox" checked={selectedField.required} onChange={(event) => updateField(flow.id, selectedField.id, { required: event.target.checked })}/> Required</label>
              {selectedField.type === 'select' && <label className="store-flow-edit-field">Choices<textarea value={(selectedField.options || []).join(', ')} onChange={(event) => updateField(flow.id, selectedField.id, { options: event.target.value.split(',').map((option) => option.trim()).filter(Boolean) })}/><small>Separate choices with commas.</small></label>}
              <fieldset className="store-question-condition"><legend>Visibility</legend>{conditionSource ? <><p>Show when <b>{conditionSource.label}</b> is</p><select aria-label={`Show ${selectedField.label} when ${conditionSource.label} is`} value={selectedField.visible_when?.equals || ''} onChange={(event) => updateField(flow.id, selectedField.id, { visible_when: { field_id: conditionSource.id, equals: event.target.value } })}>{(conditionSource.options || []).map((option) => <option key={option} value={option}>{option}</option>)}</select><label>Change condition<select value={selectedField.visible_when?.field_id || ''} onChange={(event) => updateField(flow.id, selectedField.id, { visible_when: event.target.value ? { field_id: event.target.value, equals: flow.fields.find((item) => item.id === event.target.value)?.options?.[0] || '' } : undefined })}><option value="">Always show</option>{flow.fields.filter((item) => item.id !== selectedField.id && item.type === 'select').map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label></> : <><p>This question is always shown.</p><label>Add a condition<select value="" onChange={(event) => updateField(flow.id, selectedField.id, { visible_when: event.target.value ? { field_id: event.target.value, equals: flow.fields.find((item) => item.id === event.target.value)?.options?.[0] || '' } : undefined })}><option value="">Choose a question</option>{flow.fields.filter((item) => item.id !== selectedField.id && item.type === 'select').map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label></>}</fieldset>
              <div className="store-question-detail-actions"><button className="secondary" disabled={flow.fields.findIndex((field) => field.id === selectedField.id) === 0} onClick={() => moveField(flow.id, selectedField.id, -1)}><ArrowUp size={16}/> Move up</button><button className="secondary" disabled={flow.fields.findIndex((field) => field.id === selectedField.id) === flow.fields.length - 1} onClick={() => moveField(flow.id, selectedField.id, 1)}><ArrowDown size={16}/> Move down</button><details className="store-item-menu"><summary aria-label="Question actions"><MoreHorizontal size={20}/></summary><div><button className="is-danger" onClick={() => removeQuestion(selectedField)}>Delete question</button></div></details></div>
            </div>}
          </section>
        </div>
      })()}
    </section>}
    {section === 'orders' && <StorefrontOrders/>}
    {section === 'customers' && <StorefrontCustomers/>}
    {section === 'preview' && <div className="storefront-preview" onClickCapture={(event) => { const link = (event.target as Element).closest('a'); if (link && !link.closest('.storefront-preview-note') && !link.getAttribute('href')?.startsWith('#')) event.preventDefault() }}><div className="storefront-preview-note"><span><b>Click any words, price or photo to change it.</b> Customers see changes after you save.</span>{storefrontExists && displayedURL && <span className="store-shop-link"><a href={displayedURL} target="_blank" rel="noreferrer">See my shop <ArrowUpRight size={14}/></a><button type="button" onClick={() => void copyURL()}><Copy size={14}/> {copied ? 'Copied' : 'Copy link'}</button></span>}</div>{previewStore.flows.length ? <PreviewBoundary onUseForms={() => setSection(lastForm.current)}><HojaStorefront previewStore={previewStore} editor={previewEditor}/></PreviewBoundary> : <div className="storefront-preview-empty"><h2>Let customers order</h2><p>We’ll add the usual questions: name, phone, and pickup or delivery. You can change them later.</p><button className="primary" onClick={() => createFlow('product_order', true)}>Turn on ordering</button></div>}</div>}
    {section !== 'orders' && section !== 'customers' && <footer className="store-workspace-footer">{section === 'preview' && <div className={`store-design-bar${designOpen ? ' is-open' : ''}`} role="group" aria-label="Shop design"><button type="button" className="secondary store-design-toggle" aria-expanded={designOpen} onClick={() => setDesignOpen((open) => !open)}><Palette size={15}/> Design</button><div className="store-design-options"><div className="store-design-looks" role="radiogroup" aria-label="Shop look">{storefrontLooks.map((look) => <button type="button" key={look.id} role="radio" aria-checked={settings.look === look.id} title={look.description} className={settings.look === look.id ? 'selected' : ''} onClick={() => editOnce('look', (shop) => applyLook(shop, look.id))}>{look.name}</button>)}</div><FontChoices value={settings.heading_font} onPick={(font) => editOnce('font', (shop) => shop.heading_font === font ? shop : { ...shop, heading_font: font })}/><ColourChoices value={settings.primary_color} onPick={(color) => editOnce('colour', (shop) => shop.primary_color.toUpperCase() === color ? shop : { ...shop, primary_color: color })} onChange={(color) => editShop('colour', (shop) => ({ ...shop, primary_color: color }))}/></div><button type="button" className="secondary store-design-undo" disabled={!undoSteps.length} onClick={undoEdit}><Undo2 size={15}/> Undo</button></div>}{message && <p role="status">{message}</p>}{hasUnsavedChanges && <span className="store-unsaved-indicator" role="status">{quickChanges ? `${quickChanges} ${quickChanges === 1 ? 'change' : 'changes'} not saved` : 'Unsaved changes'}</span>}{section === 'products' && !editingProductId && undoSteps.length > 0 && <button type="button" className="secondary store-quick-undo" disabled={busy} onClick={undoEdit}><Undo2 size={15} aria-hidden="true"/> Undo</button>}{section === 'business' && displayedURL && settings.published && <div className="store-published-link"><span>{import.meta.env.DEV ? 'Shop link on this PC' : 'Shop link'}<a href={displayedURL} target="_blank" rel="noreferrer">{displayedURL}<ArrowUpRight size={14}/></a></span><button className="secondary" onClick={() => void copyURL()}><Copy size={15}/>{copied ? 'Copied' : 'Copy link'}</button></div>}<button className="primary" disabled={busy || !hasUnsavedChanges} onClick={() => void publish()}>{busy ? 'Saving…' : storefrontExists ? 'Save changes' : 'Put my shop online'}</button></footer>}
    <ConfirmDialog open={pendingConfirm !== null} title={pendingConfirm?.title || ''} description={pendingConfirm?.description || ''} confirmLabel={pendingConfirm?.confirmLabel} onCancel={() => setPendingConfirm(null)} onConfirm={() => { const action = pendingConfirm?.onConfirm; setPendingConfirm(null); action?.() }}/>
  </div>
}
