import { expect, test, type Page } from '@playwright/test'

async function openWorkspace(page: Page, destination: 'home'|'forms'|'storefront' = 'storefront', existingStorefront = false) {
  await page.route('**/api/auth/me', (route) => route.fulfill({ json: { data: { name: 'workspace-admin' } } }))
  await page.route('**/api/auth/logout', (route) => route.fulfill({ json: { message: 'logged out' } }))
  await page.route('**/api/cloud/auth/signout', (route) => route.fulfill({ json: { signed_out: true } }))
  await page.route('**/api/cloud/billing', (route) => route.fulfill({ json: { state: 'trial', billing_email: 'owner@example.test', workspaces_used: 1, plan: { name: 'Starter', currency: 'KES', monthly_price_minor: 0 }, invoices: [] } }))
  await page.route('**/api/v1/public/resource/**', async (route) => {
    const doctype = decodeURIComponent(new URL(route.request().url()).pathname.split('/').at(-1) || '')
    const data = existingStorefront && doctype === 'Storefront Settings'
      ? [{ name: 'settings', business_name: 'Existing Home Business', storefront_slug: 'existing-home-business', business_kind: 'general', status: 'published' }]
      : []
    return route.fulfill({ json: { data } })
  })
  const views = new Map<string, Record<string, unknown>>()
  await page.route('**/api/v1/system/views**', async (route) => {
    const request = route.request()
    const parts = new URL(request.url()).pathname.split('/').filter(Boolean)
    const name = decodeURIComponent(parts.at(-1) === 'views' ? '' : parts.at(-1) || '')
    if (request.method() === 'GET') return route.fulfill({ json: { data: [...views.values()] } })
    const body = request.postDataJSON() as Record<string, unknown>
    const key = name || String(body.name || '')
    if (key) views.set(key, { ...body, name: key })
    return route.fulfill({ status: request.method() === 'POST' ? 201 : 200, json: { data: { version_id: 'view-v1' } } })
  })
  await page.route('**/api/v1/system/config/versions/**/activate', (route) => route.fulfill({ json: { data: { status: 'Active' } } }))
  const workflows = new Set<string>()
  await page.route('**/api/v2/workflow-definitions/preview', (route) => route.fulfill({ json: { data: { status: 'succeeded' } } }))
  await page.route('**/api/v2/workflow-definitions', async (route) => {
    const request = route.request()
    if (request.method() === 'GET') return route.fulfill({ json: { data: [...workflows].map((id) => ({ definition_id: id.split('@')[0], version: Number(id.split('@')[1]) })) } })
    const body = request.postDataJSON() as { id?: string; version?: number }
    workflows.add(`${body.id}@${body.version}`)
    return route.fulfill({ status: 201, json: { data: { definition_id: body.id, version: body.version } } })
  })
  await page.route('**/api/v1/system/doctype*', (route) => route.fulfill({ status: 201, json: { data: { status: 'Active' } } }))
  const scripts = new Map<string, Record<string, unknown>>()
  await page.route('**/api/v1/system/script**', async (route) => {
    const request = route.request()
    const name = decodeURIComponent(new URL(request.url()).pathname.split('/').at(-1) || '')
    if (request.method() === 'GET') return route.fulfill({ json: { data: [...scripts.values()] } })
    const body = request.postDataJSON() as Record<string, unknown>
    if (request.method() === 'POST') { scripts.set(String(body.name), { ...body, is_active: false }); return route.fulfill({ status: 201, json: { data: body } }) }
    const current = scripts.get(name)
    if (request.method() === 'PUT' && current) { scripts.set(name, { ...current, ...body }); return route.fulfill({ json: { data: { status: 'ok' } } }) }
    return route.fulfill({ status: 404, json: { error: { message: 'script not found' } } })
  })
  await page.route('**/api/v1/resource/**', (route) => {
    const doctype = new URL(route.request().url()).pathname.split('/').at(-1)
    if (route.request().method() === 'GET') {
      const data = existingStorefront && decodeURIComponent(doctype || '') === 'Storefront Settings'
        ? [{ name: 'settings', business_name: 'Existing Home Business', storefront_slug: 'existing-home-business', business_kind: 'general', status: 'published' }]
        : []
      return route.fulfill({ json: { data } })
    }
    return route.fulfill({ status: route.request().method() === 'POST' ? 201 : 200, json: { data: { name: `demo-${doctype}` } } })
  })
  await page.goto('/s/site-test/forms')
  if (destination === 'home') {
    await expect(page.getByRole('heading', { name: 'What would you like to work on?' })).toBeVisible()
    return
  }
  const mobileForms = page.locator('.mobile-app-nav').getByRole('button', { name: 'Forms' })
  if (await page.evaluate(() => window.innerWidth <= 680)) await mobileForms.click()
  else await page.locator('.sidebar .nav').filter({ hasText: 'Forms' }).click()
  if (destination === 'forms') {
    await expect(page.getByRole('heading', { name: /Good questions lead to/ })).toBeVisible()
    return
  }
  await page.getByRole('button', { name: 'Storefront', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Storefront', exact: true })).toBeVisible()
}

async function configureTill(page: Page, number = '1234567') {
  const paymentSetup = page.locator('details.store-payment-setup')
  if (!(await paymentSetup.evaluate((element: HTMLDetailsElement) => element.open))) await paymentSetup.locator('summary').click()
  const publicEmail = page.getByLabel('Public email')
  if (!(await publicEmail.inputValue())) await publicEmail.fill('shop@example.test')
  await page.getByRole('textbox', { name: 'Till number' }).fill(number)
}

test('mobile workspace navigation and storefront screens fit a narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await openWorkspace(page, 'home')
  const hasNoHorizontalOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
  await expect(page.locator('.mobile-app-nav')).toBeVisible()
  expect(await page.locator('.mobile-app-nav').evaluate((element) => getComputedStyle(element).position)).toBe('fixed')
  await expect(page.locator('.top-actions')).not.toHaveClass(/has-create-action/)
  await expect(page.locator('.sidebar .brand')).toContainText('Undakit')
  await expect(page.locator('.top-actions .connection')).toBeHidden()
  const homeAccountBox = await page.locator('.top-actions .account-menu-trigger').boundingBox()
  expect(homeAccountBox?.y).toBeLessThan(8)
  expect(await hasNoHorizontalOverflow()).toBe(true)
  await page.evaluate(() => window.scrollTo(0, 350))
  expect((await page.locator('.sidebar').boundingBox())?.y).toBe(0)
  await expect(page.locator('.sidebar .brand')).toContainText('Hoja')

  await page.locator('.mobile-app-nav').getByRole('button', { name: 'Forms' }).click()
  await expect(page.getByRole('heading', { name: /Good questions lead to/ })).toBeVisible()
  await expect(page.locator('.top-actions')).toHaveClass(/has-create-action/)
  await expect(page.getByRole('button', { name: 'New form' })).toBeVisible()
  expect(await hasNoHorizontalOverflow()).toBe(true)

  await page.locator('.mobile-app-nav').getByRole('button', { name: 'Storefront' }).click()
  await expect(page.locator('.store-workspace-tabs')).toBeVisible()
  const cataloguePicker = page.locator('.store-business-kind')
  await expect(cataloguePicker.getByText('Starting catalogue')).toBeVisible()
  const catalogueLayout = await cataloguePicker.evaluate((element) => {
    const label = element.querySelector('p')!.getBoundingClientRect()
    const buttons = Array.from(element.querySelectorAll('button')).map((button) => button.getBoundingClientRect())
    return { display: getComputedStyle(element).display, labelBottom: label.bottom, buttons }
  })
  expect(catalogueLayout.display).toBe('grid')
  expect(catalogueLayout.buttons).toHaveLength(3)
  expect(catalogueLayout.buttons.every((button) => button.width >= 70 && button.height >= 48)).toBe(true)
  expect(catalogueLayout.buttons.every((button) => button.top >= catalogueLayout.labelBottom)).toBe(true)
  await expect(page.locator('.top-actions')).not.toHaveClass(/has-create-action/)
  await expect(page.locator('.top-actions .connection')).toBeHidden()
  expect((await page.locator('.sidebar').boundingBox())?.y).toBe(0)
  expect(await hasNoHorizontalOverflow()).toBe(true)
  await page.setViewportSize({ width: 320, height: 720 })
  const narrowButtons = await cataloguePicker.locator('button').evaluateAll((buttons) => buttons.map((button) => {
    const rect = button.getBoundingClientRect()
    return { width: rect.width, height: rect.height }
  }))
  expect(narrowButtons.every((button) => button.width >= 60 && button.height >= 48)).toBe(true)
  expect(await hasNoHorizontalOverflow()).toBe(true)
})

test('existing storefront hides the initial catalogue picker', async ({ page }) => {
  await openWorkspace(page, 'storefront', true)
  await expect(page.getByLabel('Business name')).toHaveValue('Existing Home Business')
  await expect(page.locator('.store-business-kind')).toHaveCount(0)
})

async function mockPublishedStorefront(page: Page) {
  const config = await page.evaluate(() => JSON.parse(localStorage.getItem('hoja-storefront-settings-v1') || 'null') as {
    slug: string; business_name: string; business_kind: string; hero: Record<string, string>; copy: Record<string, string>; published?: boolean
    products: Array<{ id: string; name: string; description: string; image?: string; available: boolean; packs: Array<{ id: string; label: string; price: string; available: boolean }> }>
    flows: Array<{ id: string; type: string; title: string; description: string; confirmation: string; enabled: boolean; fields: unknown[] }>
  })
  const data: Record<string, Array<Record<string, unknown>>> = {
    'Storefront Settings': [{ name: 'settings', business_name: config.business_name, storefront_slug: config.slug, business_kind: config.business_kind, brand_color: '#0F0F12', hero_eyebrow: config.hero.eyebrow, hero_title: config.hero.title, hero_description: config.hero.description, hero_action: config.hero.action, catalogue_eyebrow: config.copy.catalogue_eyebrow, catalogue_title: config.copy.catalogue_title, bag_title: config.copy.bag_title, checkout_title: config.copy.checkout_title, status: 'published' }],
    'Storefront Product': config.products.map((product, index) => ({ name: `product-${index}`, product_id: product.id, product_name: product.name, description: product.description, category: product.category, brand: product.brand, search_terms: product.search_terms, customer_terms: product.customer_terms, image: product.image, available: product.available, pack_sizes_json: JSON.stringify(product.packs), sort_order: (index + 1) * 10, status: 'published' })),
    'Customer Flow': config.flows.filter((flow) => flow.enabled).map((flow) => ({ name: flow.id, flow_id: flow.id, flow_version: 1, flow_type: flow.type, title: flow.title, description: flow.description, confirmation: flow.confirmation, fields_json: JSON.stringify(flow.fields), status: 'published' })),
  }
  await page.route('**/api/v1/public/resource/**', (route) => {
    const doctype = decodeURIComponent(new URL(route.request().url()).pathname.split('/').at(-1) || '')
    const records = data[doctype] || []
    return route.fulfill({ json: { data: records, meta: { doctype, total: records.length } } })
  })
}

test('account menu opens profile and billing and signs out of Hoja', async ({ page }) => {
  await openWorkspace(page)
  await page.getByRole('button', { name: 'Account menu' }).click()
  await page.getByRole('menuitem', { name: 'Profile' }).click()
  await expect(page.getByRole('heading', { name: 'Account details' })).toBeVisible()
  await expect(page.getByRole('definition').filter({ hasText: 'workspace-admin' })).toBeVisible()
  await page.getByRole('button', { name: 'Account menu' }).click()
  await page.getByRole('menuitem', { name: 'Billing' }).click()
  await expect(page.getByRole('heading', { name: 'Plan and billing' })).toBeVisible()
  await expect(page.getByText('Starter')).toBeVisible()
  await page.getByRole('button', { name: 'Account menu' }).click()
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await expect(page.getByRole('heading', { name: 'Sign in to Hoja.' })).toBeVisible()
})

test('mobile Forms home has a clear header and no horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openWorkspace(page, 'forms')
  await expect(page.getByRole('heading', { name: /Good questions lead to/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'New form' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Account menu' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Start with a template' })).toBeVisible()
  const layout = await page.evaluate(() => {
    const create = document.querySelector('.top-actions > .primary')!.getBoundingClientRect()
    const account = document.querySelector('.account-menu-wrap')!.getBoundingClientRect()
    return {
      viewportWidth: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      createHeight: create.height,
      controlsOverlap: create.right > account.left && create.bottom > account.top && account.bottom > create.top,
    }
  })
  expect(layout.documentWidth).toBeLessThanOrEqual(layout.viewportWidth)
  expect(layout.createHeight).toBeGreaterThanOrEqual(44)
  expect(layout.controlsOverlap).toBe(false)
  await page.screenshot({ path: 'test-results/mobile-forms-home.png', fullPage: true })
})

test('mobile Hoja home introduces both apps and switches between them', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openWorkspace(page, 'home')
  await expect(page.getByRole('heading', { name: 'Your apps' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Ask questions. Learn from answers.' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Show what you sell. Manage orders.' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Hoja apps' }).getByRole('button', { name: 'Home' })).toHaveAttribute('aria-current', 'page')
  const layout = await page.evaluate(() => ({ viewportWidth: window.innerWidth, documentWidth: document.documentElement.scrollWidth }))
  expect(layout.documentWidth).toBeLessThanOrEqual(layout.viewportWidth)
  await page.screenshot({ path: 'test-results/mobile-app-home.png', fullPage: true })
  await expect(page.getByText('Not published')).toBeVisible()
  await expect(page.getByRole('button', { name: 'New form' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Set up Storefront' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'What would you like to work on?' })).toBeVisible()
  await page.getByRole('navigation', { name: 'Hoja apps' }).getByRole('button', { name: 'Storefront' }).click()
  await expect(page.getByRole('heading', { name: 'Storefront', exact: true })).toBeVisible()
  await page.getByRole('navigation', { name: 'Hoja apps' }).getByRole('button', { name: 'Home' }).click()
  await expect(page.getByRole('heading', { name: 'What would you like to work on?' })).toBeVisible()
  await page.getByRole('button', { name: 'New form' }).click()
  await expect(page.getByRole('textbox', { name: 'Form title' })).toHaveValue('Untitled form')
})

test('draft storefront preview follows current settings and blocks checkout submission', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 960 })
  await openWorkspace(page)
  await page.locator('details.store-hero-editor').filter({ hasText: 'Storefront introduction' }).locator('summary').click()
  await page.getByLabel('Small heading').fill('FROM THE COAST')
  await page.getByLabel('Main headline').fill('Fresh milk,\nmade local.')
  await page.getByLabel('Description').fill('Bottled daily by our family dairy.')
  await page.getByLabel('Button label').fill('See today’s milk')
  await page.getByRole('button', { name: 'Preview', exact: true }).click()
  await expect(page.getByText(/Customer view · Previewing your current draft/)).toBeVisible()
  await expect(page.getByText('FROM THE COAST')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Fresh milk, made local.' })).toBeVisible()
  await expect(page.getByText('Bottled daily by our family dairy.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'See today’s milk' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Fresh whole milk' })).toBeVisible()
  await expect(page.getByRole('searchbox')).toHaveCount(0)
  await expect(page.getByLabel('Sort products')).toHaveCount(0)
  await expect(page.getByLabel('Filter by availability')).toHaveCount(0)
  await expect(page.getByText('Price range')).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Fresh whole milk', exact: true })).toHaveAttribute('href', /\/products\/fresh-whole-milk--whole-milk$/)
  await page.screenshot({ path: 'test-results/hoja-storefront-draft-preview.png', fullPage: true })
  await page.getByRole('button', { name: 'Add 1 litre bottle Fresh whole milk' }).click()
  await page.getByLabel('Your name').fill('Preview customer')
  await page.getByLabel('Phone number').fill('+254700000000')
  await page.getByLabel('Pickup or delivery').selectOption('Pickup')
  await page.getByRole('button', { name: /Continue to payment/ }).click()
  await expect(page.getByRole('alert')).toHaveText('Preview only. This order or request has not been sent.')
  await page.getByRole('button', { name: 'Back to setup' }).click()
  await expect(page.getByRole('heading', { name: 'Business details' })).toBeVisible()
})

test('start from scratch offers an empty setup and a guided flow creation', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 960 })
  await openWorkspace(page)
  await page.getByRole('button', { name: 'Start from scratch' }).click()
  await expect(page.getByLabel('Business name')).toHaveValue('')
  await expect(page.getByLabel('Business name')).toHaveAttribute('placeholder', 'My Business')
  await expect(page.getByPlaceholder('my-business')).toHaveValue('')
  const businessInputTypography = await page.getByLabel('Business name').evaluate((element) => {
    const style = getComputedStyle(element)
    return { fontSize: style.fontSize, fontWeight: style.fontWeight, color: style.color }
  })
  await page.getByRole('button', { name: /Products · 0/ }).click()
  await page.getByRole('button', { name: 'Add product' }).click()
  await expect.poll(() => page.getByPlaceholder('Pack size').evaluate((element) => {
    const style = getComputedStyle(element)
    return { fontSize: style.fontSize, fontWeight: style.fontWeight, color: style.color }
  })).toEqual(businessInputTypography)
  await page.route('**/api/v1/upload', async (route) => {
    expect(route.request().method()).toBe('POST')
    expect(route.request().postData()).toContain('Attach Image')
    await route.fulfill({ status: 201, json: { data: { path: 'sites/local-shop/files/2026/12/whole-milk.webp', key: 'sites/local-shop/files/2026/12/whole-milk.webp', filename: 'whole-milk.webp', mime_type: 'image/webp', size: 23310 } } })
  })
  await page.route('**/api/v1/public/files/**', (route) => route.fulfill({ status: 200, contentType: 'image/webp', path: 'demo-assets/hoja-demo-whole-milk.webp' }))
  const productName = page.getByPlaceholder('Product name')
  await productName.fill('Fresh whole milk')
  await page.getByLabel('Product description').fill('Collected and bottled fresh each morning.')
  await page.getByPlaceholder('Pack size').fill('1 litre bottle')
  await page.getByLabel('Price in KSh').fill('120')
  await expect.poll(() => productName.evaluate((element) => getComputedStyle(element, '::placeholder').color)).toBe('rgb(138, 141, 150)')
  await productName.focus()
  await expect.poll(() => productName.evaluate((element) => getComputedStyle(element, '::placeholder').color)).toBe('rgba(0, 0, 0, 0)')
  await page.getByLabel('Product image Fresh whole milk').setInputFiles('demo-assets/hoja-demo-whole-milk.webp')
  await expect(page.getByAltText('Fresh whole milk preview')).toBeVisible()
  await page.screenshot({ path: 'test-results/hoja-storefront-products-editor.png', fullPage: true })
  await page.getByRole('button', { name: 'Customer flows · 0' }).click()
  await expect(page.getByText(/Choose a product order for buy-now checkout or a request flow for staff review/)).toBeVisible()
  await page.screenshot({ path: 'test-results/hoja-storefront-flow-builder.png', fullPage: true })
  await page.getByRole('button', { name: 'Product order', exact: true }).click()
  await expect(page.getByLabel('Flow title')).toHaveValue('Product order')
  await page.screenshot({ path: 'test-results/hoja-storefront-flow-editor.png', fullPage: true })
  await page.getByRole('button', { name: 'Preview', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Products', exact: true })).toBeVisible()
  await expect(page.locator('.hoja-product-art img')).toHaveAttribute('src', /public\/files\/sites\/local-shop/)
  await expect.poll(() => page.locator('.hoja-product-art img').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(800)
  await page.screenshot({ path: 'test-results/hoja-storefront-product-image-preview.png', fullPage: true })
})

test('publishing request flows requires a reply expectation and public follow-up contact', async ({ page }) => {
  await openWorkspace(page)
  await page.getByRole('button', { name: /Customer flows/ }).click()
  await page.getByRole('button', { name: 'Request flow', exact: true }).click()
  await page.getByLabel('Reply expectation shown to customers').fill('')
  await page.getByRole('button', { name: 'Publish storefront' }).click()
  await expect(page.getByRole('status')).toContainText('Set when your team will reply before publishing this request flow.')
  await page.getByLabel('Reply expectation shown to customers').fill('Within one business day')
  await page.getByRole('button', { name: 'Publish storefront' }).click()
  await expect(page.getByRole('status')).toContainText('Add a public phone number or email so customers can follow up on orders and requests.')
  await expect(page.getByLabel('Public phone number')).toBeVisible()
  await expect(page.getByLabel('Public email')).toBeVisible()
})

test('bank Paybill setup requires an account number and stores the selected destination', async ({ page }) => {
  await openWorkspace(page)
  const writes: Array<{ url: string; body: string }> = []
  page.on('request', (request) => {
    if (request.method() === 'POST' || request.method() === 'PUT') writes.push({ url: request.url(), body: request.postData() || '' })
  })
  await page.getByLabel('Business name').fill('Test shop')
  await page.getByLabel('Public email').fill('shop@example.test')
  await page.locator('details.store-payment-setup summary').click()
  await page.getByLabel('Bank account').check()
  await page.getByRole('combobox', { name: 'Bank' }).selectOption('Co-operative Bank')
  await expect(page.getByLabel('Paybill number')).toHaveValue('400200')
  await page.getByRole('button', { name: 'Publish storefront' }).click()
  await expect(page.getByText('Choose a bank and enter the bank account number for its Paybill.')).toBeVisible()
  await page.getByLabel('Bank account number').fill('1234567890')
  await page.getByRole('button', { name: 'Publish storefront' }).click()
  await expect(page.getByText('Storefront published. Share the link with your customers.')).toBeVisible()
  expect(writes.some(({ url, body }) => url.includes('/api/v1/resource/Payment%20Account') && body.includes('400200') && body.includes('1234567890'))).toBeTruthy()
  expect(writes.some(({ url, body }) => url.includes('/api/v1/resource/Storefront%20Settings') && body.includes('payment_account_id'))).toBeTruthy()
})

test('Storefront Orders sends an idempotent STK prompt and records payment only after verification', async ({ page }) => {
  await openWorkspace(page)
  const order: Record<string, unknown> = {
    name: 'order-1', reference: 'ORD-1', total: 125, currency: 'KES',
    contact_name: 'Asha Demo', contact_phone: '0712 345 678',
    status: 'Submitted', payment_status: 'Pending',
    items_json: JSON.stringify([{ name: 'Tea', pack_label: '1 pack', quantity: 1, unit_price: 125, line_total: 125 }]),
  }
  let paymentRequest: Record<string, unknown> | null = null
  let idempotencyKey = ''
  let orderUpdate: Record<string, unknown> | null = null
  await page.route('**/api/v1/resource/Sales%20Order**', async (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { data: [order] } })
    if (route.request().method() === 'PUT') {
      orderUpdate = route.request().postDataJSON() as Record<string, unknown>
      return route.fulfill({ json: { data: { ...order, ...orderUpdate } } })
    }
    return route.fallback()
  })
  await page.route('**/api/v1/resource/Customer%20Flow**', (route) => route.fulfill({ json: { data: [] } }))
  await page.route('**/api/v1/resource/Storefront%20Settings**', (route) => route.fulfill({ json: { data: [{ name: 'settings-1', storefront_slug: 'test-shop', payment_account_id: 'payment-1' }] } }))
  await page.route('**/api/v1/resource/Payment%20Account**', (route) => route.fulfill({ json: { data: [{ name: 'payment-1', enabled: 1, account_type: 'Till', number: '1234567' }] } }))
  await page.route('**/api/v1/payments', async (route) => {
    paymentRequest = route.request().postDataJSON() as Record<string, unknown>
    idempotencyKey = route.request().headers()['idempotency-key'] || ''
    return route.fulfill({ json: { data: { id: 'payment-1', provider: 'daraja', state: 'pending', amount: '125', currency: 'KES', source_doctype: 'Sales Order', source_id: 'order-1' } } })
  })
  await page.route('**/api/v1/payments/payment-1', (route) => route.fulfill({ json: { data: { id: 'payment-1', provider: 'daraja', state: 'confirmed', amount: '125', currency: 'KES', source_doctype: 'Sales Order', source_id: 'order-1', provider_reference: 'QAB123XYZ' } } }))

  await page.getByRole('button', { name: 'Orders', exact: true }).click()
  await page.getByRole('row', { name: /ORD-1/ }).click()
  await expect(page.getByRole('heading', { name: 'ORD-1' })).toBeVisible()
  await page.getByRole('button', { name: 'Send M-Pesa prompt' }).click()
  await expect(page.getByText('Paid', { exact: true })).toBeVisible()
  expect(paymentRequest).toMatchObject({ provider: 'daraja', amount: '125', currency: 'KES', contact: '254712345678', source_doctype: 'Sales Order', source_id: 'order-1', payment_method_id: 'payment-1' })
  expect(idempotencyKey).toBeTruthy()
  expect(orderUpdate).toMatchObject({ payment_status: 'Succeeded', evidence: 'QAB123XYZ' })
})

test('dairy checkout starts a guest payment and waits for confirmation before reporting an order', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 960 })
  await openWorkspace(page)
  const engineWrites: Array<{ url: string; body: string }> = []
  page.on('request', (request) => {
    if (['POST', 'PUT'].includes(request.method()) && (request.url().includes('/api/v1/resource/') || request.url().includes('/api/v1/system/doctype') || request.url().includes('/api/v1/system/script'))) engineWrites.push({ url: request.url(), body: request.postData() || '' })
  })
  await expect(page.getByRole('button', { name: /Forms/, exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Storefront', exact: true })).toHaveClass(/active/)
  await page.screenshot({ path: 'test-results/hoja-storefront-workspace.png', fullPage: true })
  await page.route('**/api/v1/upload', (route) => route.fulfill({ status: 201, json: { data: { path: 'sites/milk-house/files/2026/12/whole-milk.webp', key: 'sites/milk-house/files/2026/12/whole-milk.webp', filename: 'whole-milk.webp', mime_type: 'image/webp', size: 23310 } } }))
  await page.route('**/api/v1/public/files/**', (route) => route.fulfill({ status: 200, contentType: 'image/webp', path: 'demo-assets/hoja-demo-whole-milk.webp' }))
  await page.getByRole('button', { name: /Products · 2/ }).click()
  await page.getByLabel('Product image Fresh whole milk').setInputFiles('demo-assets/hoja-demo-whole-milk.webp')
  await expect(page.getByAltText('Fresh whole milk preview')).toBeVisible()
  await page.getByRole('button', { name: 'Business and link' }).click()
  await page.getByLabel('Business name').fill('Milk House')
  await configureTill(page)
  await page.getByRole('button', { name: 'Publish storefront' }).click()
  await expect(page.getByText('Storefront published. Share the link with your customers.')).toBeVisible()
  expect(engineWrites.filter((write) => write.url.includes('/api/v1/system/doctype')).length).toBeGreaterThanOrEqual(3)
  expect(engineWrites.some((write) => write.url.includes('Storefront%20Settings') && write.body.includes('DAIRY FROM OUR FARM'))).toBeTruthy()
  expect(engineWrites.some((write) => write.url.includes('Storefront%20Product') && write.body.includes('Fresh whole milk'))).toBeTruthy()
  expect(engineWrites.some((write) => write.url.includes('Customer%20Flow') && write.body.includes('product_order'))).toBeTruthy()
  const paidOrderScript = engineWrites.find((write) => write.url.includes('/api/v1/system/script') && write.body.includes('storefront_sales_order_before_insert_v1'))
  const paidOrderSource = paidOrderScript ? JSON.parse(paidOrderScript.body).script as string : ''
  expect(paidOrderSource).toContain('A valid checkout is required to create this order.')
  expect(paidOrderSource).toContain('["Pending", "Succeeded", "Failed", "Refunded"]')
  expect(paidOrderSource).toContain('doc.status = "Submitted"')
  const storeLink = (await page.locator('.store-published-link a').getAttribute('href'))!
  expect(storeLink).toContain('/s/site-test/shop/milk-house')
  await page.evaluate(() => { const key = 'hoja-storefront-settings-v1'; const data = JSON.parse(localStorage.getItem(key)!); data.products[1].available = false; data.products[0].category = 'Milk'; data.products[0].brand = 'Coast Dairy'; data.products[1].category = 'Cultured'; localStorage.setItem(key, JSON.stringify(data)) })
  await mockPublishedStorefront(page)
  await page.goto(storeLink)
  await expect(page.getByRole('heading', { name: 'Milk and dairy', exact: true })).toBeVisible()
  const milkDetails = page.getByRole('link', { name: 'View details' }).first()
  await expect(milkDetails).toHaveAttribute('href', /\/s\/site-test\/shop\/milk-house\/products\//)
  await milkDetails.click()
  await expect(page.getByRole('heading', { name: 'Fresh whole milk', exact: true })).toBeVisible()
  await expect(page.getByText('KSh 120', { exact: true }).first()).toBeVisible()
  await page.getByRole('link', { name: '← Back to all products' }).click()
  await expect(page.getByRole('heading', { name: 'Milk and dairy', exact: true })).toBeVisible()
  await expect(page.getByText('1 of 2 products')).toBeVisible()
  await page.getByLabel('Filter by availability').selectOption('all')
  await expect(page.getByRole('heading', { name: 'Creamy yoghurt' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add 500 g jar Creamy yoghurt' })).toBeDisabled()
  await page.locator('.hoja-price-filter summary').click()
  await page.getByLabel('Minimum price in KSh').fill('130')
  await page.getByLabel('Maximum price in KSh').fill('180')
  await expect(page.getByRole('heading', { name: 'Creamy yoghurt' })).toBeVisible()
  await page.getByRole('button', { name: 'Remove availability filter' }).click()
  await expect(page.getByRole('heading', { name: 'No matching products' })).toBeVisible()
  await expect(page.getByText('Min: KSh 130')).toBeVisible()
  await expect(page.getByText('Max: KSh 180')).toBeVisible()
  await page.getByRole('button', { name: 'Remove minimum price' }).click()
  await expect(page.getByRole('heading', { name: 'Fresh whole milk' })).toBeVisible()
  await expect(page.getByText('Max: KSh 180')).toBeVisible()
  await page.getByRole('button', { name: 'Clear all' }).click()
  await page.getByLabel('Filter by availability').selectOption('available')
  await page.evaluate(() => { const key = 'hoja-storefront-settings-v1'; const data = JSON.parse(localStorage.getItem(key)!); data.products[1].available = true; localStorage.setItem(key, JSON.stringify(data)) })
  await mockPublishedStorefront(page)
  await page.reload()
  await page.screenshot({ path: 'test-results/hoja-storefront-customer.png', fullPage: true })
  await page.getByRole('searchbox', { name: 'Search products, brands, or options' }).fill('500 ml')
  await expect(page.getByRole('heading', { name: 'Fresh whole milk' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Creamy yoghurt' })).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('searchbox', { name: 'Search products, brands, or options' })).toHaveValue('500 ml')
  await expect(page.getByRole('heading', { name: 'Fresh whole milk' })).toBeVisible()
  await page.getByRole('searchbox', { name: 'Search products, brands, or options' }).fill('Coast Dairy')
  await page.getByRole('searchbox', { name: 'Search products, brands, or options' }).press('Enter')
  await expect(page.getByRole('heading', { name: 'Fresh whole milk' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Creamy yoghurt' })).toHaveCount(0)
  await page.getByRole('searchbox', { name: 'Search products, brands, or options' }).fill('no such product')
  await expect(page.getByRole('heading', { name: 'No matching products' })).toBeVisible()
  await page.getByRole('button', { name: 'Clear all' }).click()
  await page.locator('.hoja-price-filter summary').click()
  await page.getByLabel('Minimum price in KSh').fill('130')
  await page.getByLabel('Maximum price in KSh').fill('180')
  await expect(page.getByRole('heading', { name: 'Fresh whole milk' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Creamy yoghurt' })).toBeVisible()
  await page.getByRole('button', { name: 'Clear all' }).click()
  await page.getByRole('button', { name: 'Add 1 litre bottle Fresh whole milk' }).click()
  await expect(page.getByRole('status')).toContainText('added to your bag')
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.getByRole('link', { name: /Review bag · 1 items/ })).toBeVisible()
  await page.screenshot({ path: 'test-results/hoja-storefront-mobile-bag.png', fullPage: true })
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 390)
  await page.getByLabel('Your name').fill('Asha Demo')
  await page.getByLabel('Phone number').fill('+254700000000')
  await page.getByLabel('Pickup or delivery').selectOption('Pickup')
  expect(await page.evaluate(() => {
    const cart = document.querySelector('.hoja-cart')
    const form = document.querySelector('.hoja-form')
    return Boolean(cart && form && (cart.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING))
  })).toBe(true)
  await expect(page.getByText('Estimated', { exact: false })).toHaveCount(0)
  await page.getByRole('button', { name: 'Increase Fresh whole milk' }).click()
  await expect(page.getByLabel('Your name')).toHaveValue('Asha Demo')
  await expect(page.getByLabel('Phone number')).toHaveValue('+254700000000')
  await expect(page.locator('.hoja-cart .hoja-total').getByText('KSh 240', { exact: true })).toBeVisible()
  let submittedOrder: Record<string, unknown> | null = null
  let idempotencyKey = ''
  await page.route('**/api/v1/public/resource/Checkout%20Attempt', async (route) => {
    submittedOrder = route.request().postDataJSON() as Record<string, unknown>
    idempotencyKey = route.request().headers()['idempotency-key'] || ''
    await route.fulfill({ status: 201, json: { data: { name: 'checkout-1', reference: 'CHK-checkout-1' } } })
  })
  await page.route('**/api/v1/v/checkout', (route) => route.fulfill({ status: 202, json: { data: { capability: 'c'.repeat(64), state: 'pending' } } }))
  let paymentChecks = 0
  await page.route('**/api/v1/v/checkout/status', (route) => { paymentChecks++; return route.fulfill({ json: { data: { state: paymentChecks > 1 ? 'confirmed' : 'pending' } } }) })
  await page.getByRole('button', { name: /Continue to payment/ }).click()
  await expect(page.getByRole('heading', { name: 'Check these details before the prompt.' })).toBeVisible()
  await page.getByRole('button', { name: 'Send M-Pesa prompt' }).click()
  await expect(page.getByRole('heading', { name: 'Your order is being prepared.' })).toBeVisible({ timeout: 5000 })
  const orderReference = String(submittedOrder?.purchase_reference || '')
  expect(orderReference).toMatch(/^ORD-/)
  await expect(page.locator('.hoja-reference')).toContainText(orderReference)
  await expect(page.getByRole('link', { name: 'Back to storefront' })).toHaveAttribute('href', '/s/site-test/shop/milk-house/')
  expect(submittedOrder).toMatchObject({ flow_id: 'product-order', flow_version: 1, cart_json: [{ product_id: 'whole-milk', pack_size_id: '1l', quantity: 2 }], customer_answers_json: { contact_name: 'Asha Demo', contact_phone: '+254700000000', delivery_method: 'Pickup' } })
  expect(submittedOrder).not.toHaveProperty('amount')
  expect(submittedOrder).not.toHaveProperty('items_json')
  expect(idempotencyKey).toBeTruthy()
  expect(paymentChecks).toBeGreaterThan(1)
  expect(engineWrites.some((write) => write.url.includes('/api/v1/public/resource/Sales%20Order'))).toBeFalsy()
})

test('re-publishing an unchanged storefront does not create duplicate flow versions', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 960 })
  await openWorkspace(page)
  const records = new Map<string, Array<Record<string, unknown>>>()
  await page.route('**/api/v1/resource/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const parts = url.pathname.split('/').filter(Boolean)
    const doctype = decodeURIComponent(parts[parts.length - (request.method() === 'PUT' ? 2 : 1)] || '')
    const list = records.get(doctype) || []
    if (request.method() === 'GET') return route.fulfill({ json: { data: list } })
    if (request.method() === 'POST') {
      const saved = { name: `record-${doctype}-${list.length + 1}`, ...(request.postDataJSON() as Record<string, unknown>) }
      records.set(doctype, [...list, saved])
      return route.fulfill({ status: 201, json: { data: saved } })
    }
    if (request.method() === 'PUT') {
      const name = decodeURIComponent(parts.at(-1) || '')
      const fields = request.postDataJSON() as Record<string, unknown>
      const updated = list.map((record) => record.name === name ? { ...record, ...fields } : record)
      records.set(doctype, updated)
      return route.fulfill({ json: { data: updated.find((record) => record.name === name) || {} } })
    }
    return route.fulfill({ status: 405, json: { error: 'method not allowed' } })
  })
  await configureTill(page)
  await page.getByRole('button', { name: 'Publish storefront' }).click()
  await expect(page.getByRole('button', { name: 'Update storefront' })).toBeVisible()
  await page.getByRole('button', { name: 'Update storefront' }).click()
  await expect(page.getByText('Storefront published. Share the link with your customers.')).toBeVisible()
  expect(records.get('Customer Flow')).toHaveLength(1)
})

test('bakery custom request submits the published flow answers and confirms the backend reference', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 960 })
  await openWorkspace(page)
  await page.getByRole('button', { name: 'Bakery' }).click()
  await configureTill(page)
  await page.getByRole('button', { name: 'Publish storefront' }).click()
  await expect(page.getByText('Storefront published. Share the link with your customers.')).toBeVisible()
  const shopURL = await page.locator('.store-published-link a').getAttribute('href')
  await mockPublishedStorefront(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(shopURL!)
  await expect(page.getByRole('heading', { name: 'Available today' })).toBeVisible()
  await page.screenshot({ path: 'test-results/hoja-storefront-bakery-mobile.png', fullPage: true })
  await page.getByRole('button', { name: 'Request a custom cake', exact: true }).click()
  await page.getByLabel('Size or servings').selectOption('8–12 servings')
  await page.getByLabel('Flavour').fill('Vanilla')
  await page.getByLabel('Theme and design').fill('Garden flowers in soft green and cream')
  await page.getByLabel('Event date').fill('2027-06-12')
  await page.getByLabel('Ready by').fill('14:00')
  await page.getByLabel('Pickup or delivery').selectOption('Pickup')
  await page.getByLabel('Your name').fill('Asha Demo')
  await page.getByLabel('Phone number').fill('+254700000000')
  let submittedRequest: Record<string, unknown> | null = null
  let idempotencyKey = ''
  await page.route('**/api/v1/public/resource/Customer%20Request', async (route) => {
    submittedRequest = route.request().postDataJSON() as Record<string, unknown>
    idempotencyKey = route.request().headers()['idempotency-key'] || ''
    await route.fulfill({ status: 201, json: { data: { reference: 'CR-LOCAL-TEST-1' } } })
  })
  await page.getByRole('button', { name: 'Send request' }).click()
  await expect(page.getByRole('heading', { name: 'Request received.' })).toBeVisible()
  await expect(page.getByText('Reference: CR-LOCAL-TEST-1')).toBeVisible()
  expect(submittedRequest).toMatchObject({ flow_id: 'cake-request', flow_version: 1, request_data_json: { size: '8–12 servings', flavour: 'Vanilla', design: 'Garden flowers in soft green and cream', event_date: '2027-06-12', ready_by: '14:00', delivery_method: 'Pickup', contact_name: 'Asha Demo', contact_phone: '+254700000000' } })
  expect(idempotencyKey).toBeTruthy()
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 390)
})
