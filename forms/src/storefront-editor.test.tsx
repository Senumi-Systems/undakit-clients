// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { countQuickChanges, productInStock, QuickProductRow, setProductStock, applyShopImage, applyShopPack, applyShopText, cleanPrice, cleanShopText, EditablePrice, EditableText, PreviewBoundary } from './storefront-editor'
import type { StorefrontEditor } from './storefront-editor'

const shop = { business_name: 'Milk House', hero: { eyebrow: 'FARM', title: 'Milk,\nready.', description: 'Order milk.', action: 'Shop' }, copy: { catalogue_eyebrow: 'FARM', catalogue_title: 'Milk', bag_title: 'BAG', checkout_title: 'Order' }, products: [{ id: 'a.b', name: 'Milk', description: 'Fresh' }, { id: 'c', name: 'Yoghurt', description: '' }] }
const mockEditor = (change: Partial<StorefrontEditor> = {}): StorefrontEditor => ({ onText: vi.fn(), onTextStart: vi.fn(), onImage: vi.fn(), uploading: '', packPrice: () => '900', onPack: vi.fn(), isAvailable: () => true, onAvailable: vi.fn(), onMore: vi.fn(), onAdd: vi.fn(), newProductId: '', ...change })
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('editing the shop on its preview', () => {
  it('changes only the clicked text', () => {
    expect(applyShopText(shop, 'hero.title', 'New\nline ')).toEqual({ ...shop, hero: { ...shop.hero, title: 'New\nline' } })
    expect(applyShopText(shop, 'product.name.a.b', 'Whole milk').products).toEqual([{ ...shop.products[0], name: 'Whole milk' }, shop.products[1]])
  })
  it('keeps required text when it is cleared, and allows optional text to be empty', () => {
    expect(applyShopText(shop, 'business_name', '  ')).toBe(shop)
    expect(applyShopText(shop, 'hero.eyebrow', '').hero.eyebrow).toBe('')
  })
  it('returns the same shop when nothing changed', () => { expect(applyShopText(shop, 'copy.bag_title', 'BAG')).toBe(shop) })
  it('keeps single-line text on one line and within the form limits', () => {
    expect(cleanShopText('hero.action', 'Shop\nnow')).toBe('Shop now')
    expect(cleanShopText('hero.action', 'x'.repeat(50))).toHaveLength(32)
  })
  it('replaces a photo without touching other products', () => {
    expect(applyShopImage(shop, 'product.a.b', 'p.png').products).toEqual([{ ...shop.products[0], image: 'p.png', images: ['p.png'] }, shop.products[1]])
    const gallery = { ...shop, products: [{ ...shop.products[0], image: '1.png', images: ['1.png', '2.png', '3.png'] }] }
    expect(applyShopImage(gallery, 'product.a.b', 'p.png').products[0]).toMatchObject({ image: 'p.png', images: ['p.png', '2.png', '3.png'] })
    expect(applyShopImage(shop, 'cover_image', 'c.png')).toMatchObject({ cover_image: 'c.png' })
  })
  it('never renders typed text as HTML, and Escape restores the original', () => {
    const editor = mockEditor()
    const host = document.body.appendChild(document.createElement('div')); const root = createRoot(host)
    act(() => root.render(<EditableText path="business_name" value="<img src=x>" editor={editor}/>))
    const node = host.querySelector<HTMLElement>('.hoja-edit-text')!
    expect(host.querySelector('img')).toBeNull(); expect(node.textContent).toBe('<img src=x>')
    act(() => node.focus()); node.textContent = 'Changed'
    act(() => { node.dispatchEvent(new Event('input', { bubbles: true })) }); expect(editor.onText).toHaveBeenLastCalledWith('business_name', 'Changed')
    act(() => { node.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
    expect(editor.onText).toHaveBeenLastCalledWith('business_name', '<img src=x>'); expect(node.textContent).toBe('<img src=x>')
    act(() => root.unmount())
  })
  it('reads prices the way people type them', () => {
    expect(['KSh 1,200', '99.5', '1.2.3', 'abc', '.'].map(cleanPrice)).toEqual(['1200', '99.5', '1.23', '', '.'])
  })
  it('changes one price and never saves an empty or broken one', () => {
    const packs = [{ id: 'k', label: '1 kg', price: '900', available: true }, { id: 'h', label: '500 g', price: '500', available: true }]
    const priced = { ...shop, products: [{ ...shop.products[0], packs }] }
    expect(applyShopPack(priced, 'a.b', 'k', { price: '1,050' }).products[0].packs).toEqual([{ ...packs[0], price: '1050' }, packs[1]])
    for (const price of ['', '.', 'free', '900']) expect(applyShopPack(priced, 'a.b', 'k', { price })).toBe(priced)
    expect(applyShopPack(priced, 'a.b', 'k', { label: ' ' })).toBe(priced)
    expect(applyShopPack(priced, 'a.b', 'missing', { price: '5' })).toBe(priced)
  })
  it('shows a price that is not set as empty, not as zero', () => {
    const host = document.body.appendChild(document.createElement('div')); const root = createRoot(host)
    act(() => root.render(<EditablePrice productId="c" packId="k" name="Yoghurt" editor={mockEditor({ packPrice: () => '' })}/>))
    expect(host.querySelector('input')!.value).toBe('')
    act(() => root.unmount())
  })
  it('counts price and stock changes, and notices any other change', () => {
    const one = { products: [{ id: 'a', name: 'Bread', available: true, packs: [{ id: 's', price: '100', available: true }, { id: 'l', price: '200', available: false }] }] }
    const edit = (change: object) => ({ products: [{ ...one.products[0], ...change }] })
    expect(countQuickChanges(one, one)).toBe(0)
    expect(countQuickChanges(one, edit({ available: false, packs: [{ ...one.products[0].packs[0], price: '110' }, one.products[0].packs[1]] }))).toBe(2)
    expect(countQuickChanges(one, edit({ name: 'Brown bread' }))).toBeNull()
    expect(countQuickChanges(one, { products: [] })).toBeNull()
  })
  it('puts a product back in stock even when all its sizes were sold out', () => {
    const product = { id: 'a', available: true, packs: [{ id: 's', price: '1', available: false }] }
    expect(productInStock(product)).toBe(false)
    expect(productInStock(setProductStock(product, true))).toBe(true)
    const mixed = { id: 'a', available: false, packs: [{ id: 's', price: '1', available: false }, { id: 'l', price: '2', available: true }] }
    expect(setProductStock(mixed, true).packs).toBe(mixed.packs)
  })
  it('changes price and stock from the product list', () => {
    const editor = mockEditor({ packPrice: () => '3200' })
    const open = vi.fn(), host = document.body.appendChild(document.createElement('div')), root = createRoot(host)
    act(() => root.render(<QuickProductRow product={{ id: 'a', name: 'Cake', available: true, packs: [{ id: 's', label: '1 kg', price: '3200', available: true }] }} image={null} savedPrice={() => '3000'} editor={editor} onOpen={open}/>))
    const price = host.querySelector<HTMLInputElement>('.hoja-edit-price input')!
    expect(price.value).toBe('3,200')
    act(() => price.focus())
    expect(price.value).toBe('3200')
    expect(host.querySelector('.is-changed')).toBeTruthy()
    act(() => host.querySelector<HTMLInputElement>('[role=switch]')!.click())
    expect(editor.onAvailable).toHaveBeenCalledWith('a', false)
    act(() => host.querySelector<HTMLButtonElement>('.store-quick-open')!.click())
    expect(open).toHaveBeenCalled()
    act(() => root.unmount())
  })
  it('offers the forms when the preview cannot be drawn', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    const Broken = () => { throw new Error('preview failed') }
    const useForms = vi.fn(); const host = document.body.appendChild(document.createElement('div')); const root = createRoot(host)
    act(() => root.render(<PreviewBoundary onUseForms={useForms}><Broken/></PreviewBoundary>))
    expect(host.textContent).toContain('Your changes are still here')
    act(() => host.querySelector('button')!.click()); expect(useForms).toHaveBeenCalledOnce()
    act(() => root.unmount()); quiet.mockRestore()
  })
})
