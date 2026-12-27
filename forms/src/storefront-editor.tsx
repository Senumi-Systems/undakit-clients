import { Component, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { ImagePlus, Plus, SlidersHorizontal } from 'lucide-react'

/** What an owner can change by clicking on the shop preview. */
export type ShopTextPath = 'business_name' | `hero.${'eyebrow' | 'title' | 'description' | 'action'}` | `copy.${'catalogue_eyebrow' | 'catalogue_title' | 'bag_title' | 'checkout_title'}` | `product.${'name' | 'description'}.${string}`
export type ShopImageTarget = 'logo' | 'cover_image' | `product.${string}`
export type StorefrontEditor = {
  onText: (path: ShopTextPath, value: string) => void
  onTextStart: () => void
  onImage: (target: ShopImageTarget, file: File) => void
  uploading: string
  /** The saved text of a price, so a price that is not set yet stays empty instead of showing 0. */
  packPrice: (productId: string, packId: string) => string
  onPack: (productId: string, packId: string, change: { label?: string; price?: string }) => void
  isAvailable: (productId: string) => boolean
  onAvailable: (productId: string, available: boolean) => void
  onMore: (productId: string) => void
  onAdd: () => void
  newProductId: string
}

type EditableShop = {
  business_name: string
  hero: { eyebrow: string; title: string; description: string; action: string }
  copy: { catalogue_eyebrow: string; catalogue_title: string; bag_title: string; checkout_title: string }
  products: Array<{ id: string; name: string; description: string; image?: string; images?: string[]; available?: boolean; packs?: Array<{ id: string; label: string; price: string; available: boolean }> }>
}
type TextRule = { label: string; max: number; required?: boolean; multiline?: boolean }

// The lengths match the settings form, so both ways of editing accept the same text.
const textRules: Record<string, TextRule> = {
  business_name: { label: 'Business name', max: 140, required: true },
  'hero.eyebrow': { label: 'Small heading', max: 60 },
  'hero.title': { label: 'Main headline', max: 100, required: true, multiline: true },
  'hero.description': { label: 'Description', max: 240, multiline: true },
  'hero.action': { label: 'Button label', max: 32, required: true },
  'copy.catalogue_eyebrow': { label: 'Catalogue heading', max: 60 },
  'copy.catalogue_title': { label: 'Catalogue title', max: 80, required: true },
  'copy.bag_title': { label: 'Bag heading', max: 60, required: true },
  'copy.checkout_title': { label: 'Checkout title', max: 80, required: true },
  'product.name': { label: 'Product name', max: 140, required: true },
  'pack.label': { label: 'Size', max: 60, required: true },
  'product.description': { label: 'Product description', max: 1000, multiline: true },
}
type EditablePath = ShopTextPath | 'pack.label'
export function shopTextRule(path: EditablePath): TextRule {
  return textRules[path.startsWith('product.') ? path.split('.').slice(0, 2).join('.') : path]
}

export function cleanShopText(path: EditablePath, value: string): string {
  const rule = shopTextRule(path)
  const text = value.replace(/\u00a0/g, ' ').replace(/\r\n?/g, '\n')
  return (rule.multiline ? text : text.replace(/\s*\n\s*/g, ' ')).slice(0, rule.max).trim()
}

/** Returns the same object when nothing changes, so callers can skip undo steps and saving. */
export function applyShopText<T extends EditableShop>(shop: T, path: ShopTextPath, value: string): T {
  const text = cleanShopText(path, value)
  if (!text && shopTextRule(path).required) return shop
  if (path === 'business_name') return shop.business_name === text ? shop : { ...shop, business_name: text }
  const [group, field, ...rest] = path.split('.')
  if (group === 'product') {
    const id = rest.join('.')
    const product = shop.products.find((item) => item.id === id)
    if (!product || product[field as 'name' | 'description'] === text) return shop
    return { ...shop, products: shop.products.map((item) => item.id === id ? { ...item, [field]: text } : item) }
  }
  const section = shop[group as 'hero' | 'copy'] as Record<string, string>
  return section[field] === text ? shop : { ...shop, [group]: { ...section, [field]: text } }
}

export function applyShopImage<T extends EditableShop & { logo?: string; cover_image?: string }>(shop: T, target: ShopImageTarget, path: string): T {
  if (target === 'logo' || target === 'cover_image') return { ...shop, [target]: path }
  const id = target.slice('product.'.length)
  return { ...shop, products: shop.products.map((item) => item.id === id ? { ...item, image: path, images: [path, ...(item.images || []).slice(1)] } : item) }
}

/** Keeps digits and one decimal point, so "KSh 1,200" becomes "1200". */
export function cleanPrice(value: string): string {
  const [whole, ...decimals] = value.replace(/[^\d.]/g, '').split('.')
  return whole.slice(0, 9) + (decimals.length ? `.${decimals.join('').slice(0, 2)}` : '')
}

export function applyShopPack<T extends EditableShop>(shop: T, productId: string, packId: string, change: { label?: string; price?: string }): T {
  const pack = shop.products.find((item) => item.id === productId)?.packs?.find((item) => item.id === packId)
  if (!pack) return shop
  const label = change.label === undefined ? pack.label : cleanShopText('pack.label', change.label) || pack.label
  const typed = change.price === undefined ? '' : cleanPrice(change.price)
  const price = /\d/.test(typed) ? String(Number(typed)) : pack.price
  if (label === pack.label && price === pack.price) return shop
  return { ...shop, products: shop.products.map((item) => item.id === productId ? { ...item, packs: item.packs?.map((entry) => entry.id === packId ? { ...entry, label, price } : entry) } : item) }
}

export function EditableText({ path, value, editor, onText = (text) => editor.onText(path as ShopTextPath, text), focusOnAdd }: { path: EditablePath; value: string; editor: StorefrontEditor; onText?: (value: string) => void; focusOnAdd?: boolean }) {
  const node = useRef<HTMLSpanElement>(null)
  const before = useRef(value)
  const rule = shopTextRule(path)
  // The browser owns the text while it is being typed; React only writes it when focus is elsewhere.
  useLayoutEffect(() => { if (node.current && document.activeElement !== node.current) node.current.textContent = value }, [value])
  useEffect(() => { if (focusOnAdd && node.current) { node.current.focus({ preventScroll: true }); node.current.scrollIntoView?.({ block: 'center', behavior: 'smooth' }) } }, [focusOnAdd])
  return <span ref={node} className="hoja-edit-text" contentEditable="plaintext-only" suppressContentEditableWarning role="textbox" tabIndex={0} aria-label={rule.label} aria-multiline={rule.multiline || undefined} data-placeholder={`Add ${rule.label.toLowerCase()}`} spellCheck
    onClick={(event) => { event.preventDefault(); event.stopPropagation() }}
    onFocus={() => { before.current = value; editor.onTextStart() }}
    onBeforeInput={(event) => {
      const added = (event.nativeEvent as InputEvent).data || ''
      if (added && (event.currentTarget.textContent || '').length - (getSelection()?.toString().length || 0) + added.length > rule.max) event.preventDefault()
    }}
    onInput={(event) => onText(event.currentTarget.textContent || '')}
    onBlur={(event) => {
      const text = cleanShopText(path, event.currentTarget.textContent || '')
      event.currentTarget.textContent = text || (rule.required ? value : '')
    }}
    onKeyDown={(event) => {
      if (event.nativeEvent.isComposing) return
      if (event.key === 'Escape') { event.currentTarget.textContent = before.current; onText(before.current); event.currentTarget.blur() }
      if (event.key === 'Enter' && !rule.multiline) { event.preventDefault(); event.currentTarget.blur() }
    }}/>
}

export function EditablePhoto({ target, label, editor }: { target: ShopImageTarget; label: string; editor: StorefrontEditor }) {
  const busy = editor.uploading === target
  return <label className={`hoja-edit-photo is-${target.split('.')[0]}`}><ImagePlus size={14} aria-hidden="true"/>{busy ? 'Uploading…' : label}<input type="file" accept="image/jpeg,image/png,image/webp" aria-label={label} disabled={Boolean(editor.uploading)} onChange={(event) => { const file = event.target.files?.[0]; if (file) editor.onImage(target, file); event.currentTarget.value = '' }}/></label>
}

type StockProduct = { id: string; available: boolean; packs: Array<{ id: string; price: string; available: boolean }> }

/** A product counts as in stock only when customers can buy at least one size. */
export function productInStock(product: StockProduct): boolean {
  return product.available && product.packs.some((pack) => pack.available)
}

/** Turning a product back on also turns its sizes on when every one of them was sold out. */
export function setProductStock<T extends StockProduct>(product: T, available: boolean): T {
  const packs = available && !product.packs.some((pack) => pack.available) ? product.packs.map((pack) => ({ ...pack, available: true })) : product.packs
  return { ...product, available, packs }
}

/** How many prices and stock switches changed, or null when something else changed too. */
export function countQuickChanges<T extends { products: StockProduct[] }>(saved: T, now: T): number | null {
  let count = 0
  const products = now.products.map((product) => {
    const before = saved.products.find((item) => item.id === product.id)
    if (!before) return product
    if (productInStock(before) !== productInStock(product)) count++
    const packs = product.packs.map((pack) => {
      const old = before.packs.find((item) => item.id === pack.id)
      if (!old) return pack
      if (old.price !== pack.price) count++
      return { ...pack, price: old.price, available: old.available }
    })
    return { ...product, available: before.available, packs }
  })
  return JSON.stringify({ ...now, products }) === JSON.stringify(saved) ? count : null
}

/** One product in the owner's list, with its prices and stock ready to change. */
export function QuickProductRow({ product, image, savedPrice, editor, onOpen }: { product: Omit<StockProduct, 'packs'> & { name: string; packs: Array<StockProduct['packs'][number] & { label: string }> }; image: ReactNode; savedPrice: (packId: string) => string | undefined; editor: StorefrontEditor; onOpen: () => void }) {
  const name = product.name || 'Unnamed product'
  const inStock = productInStock(product)
  return <li className={`store-quick-row${inStock ? '' : ' is-sold-out'}`}>
    <button type="button" className="store-quick-open" onClick={onOpen}>{image}<span><b>{name}</b><small>Edit details</small></span></button>
    <div className="store-quick-prices">{product.packs.map((pack) => {
      const saved = savedPrice(pack.id)
      return <div key={pack.id} className={saved !== undefined && saved !== pack.price ? 'is-changed' : undefined}>
        {product.packs.length > 1 && <span>{pack.label || 'Size'}{inStock && !pack.available && <em>Sold out</em>}</span>}
        <EditablePrice productId={product.id} packId={pack.id} name={product.packs.length > 1 ? `${name}, ${pack.label || 'size'}` : name} editor={editor} grouped/>
      </div>
    })}</div>
    <label className="store-quick-stock"><input type="checkbox" role="switch" aria-label={`${name} in stock`} checked={inStock} onChange={(event) => editor.onAvailable(product.id, event.target.checked)}/><i aria-hidden="true"/><span aria-hidden="true">{inStock ? 'In stock' : 'Sold out'}</span></label>
  </li>
}

/** "3200" reads as "3,200" while it is not being typed. */
const groupPrice = (price: string) => price && Number.isFinite(Number(price)) ? Number(price).toLocaleString('en-KE', { maximumFractionDigits: 2 }) : price

export function EditablePrice({ productId, packId, name, editor, grouped }: { productId: string; packId: string; name: string; editor: StorefrontEditor; grouped?: boolean }) {
  const saved = editor.packPrice(productId, packId)
  const [draft, setDraft] = useState<string | null>(null)
  const before = useRef(saved)
  return <label className={`hoja-edit-price${saved ? '' : ' is-empty'}`}>KSh<input inputMode="decimal" autoComplete="off" size={Math.max(5, (draft ?? saved).length)} placeholder="Price" aria-label={`Price of ${name}`} value={draft ?? (grouped ? groupPrice(saved) : saved)}
    onFocus={(event) => { before.current = saved; setDraft(saved); editor.onTextStart(); event.currentTarget.select() }}
    onChange={(event) => { const price = cleanPrice(event.target.value); setDraft(price); editor.onPack(productId, packId, { price }) }}
    onBlur={() => setDraft(null)}
    onKeyDown={(event) => {
      if (event.key === 'Escape') { setDraft(before.current); editor.onPack(productId, packId, { price: before.current }); event.currentTarget.blur() }
      if (event.key === 'Enter') event.currentTarget.blur()
    }}/></label>
}

export function ProductControls({ productId, name, editor }: { productId: string; name: string; editor: StorefrontEditor }) {
  return <div className="hoja-edit-controls"><label><input type="checkbox" role="switch" aria-label={`${name || 'New product'} in stock`} checked={editor.isAvailable(productId)} onChange={(event) => editor.onAvailable(productId, event.target.checked)}/><i aria-hidden="true"/>{editor.isAvailable(productId) ? 'In stock' : 'Sold out'}</label><button type="button" aria-label={`Sizes and more for ${name || 'new product'}`} onClick={() => editor.onMore(productId)}><SlidersHorizontal size={14} aria-hidden="true"/> Sizes and more</button></div>
}

export function AddProductTile({ editor }: { editor: StorefrontEditor }) {
  return <button type="button" className="hoja-add-product" onClick={editor.onAdd}><Plus size={22} aria-hidden="true"/><b>Add product</b><span>Give it a name, price and photo.</span></button>
}

/** Keeps the forms and any unsaved changes usable if the shop preview cannot be drawn. */
export class PreviewBoundary extends Component<{ onUseForms: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    if (!this.state.failed) return this.props.children
    return <div className="storefront-preview-empty" role="alert"><h2>The preview could not open</h2><p>Your changes are still here. You can keep working with the forms.</p><button type="button" className="primary" onClick={this.props.onUseForms}>Use forms instead</button><button type="button" className="secondary" onClick={() => this.setState({ failed: false })}>Try the preview again</button></div>
  }
}
