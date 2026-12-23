import { expect, test, type Page } from '@playwright/test'

async function openWorkspace(page: Page) {
  await page.route('**/api/auth/me', (route) => route.fulfill({ json: { data: { name: 'workspace-admin' } } }))
  await page.route('**/api/auth/logout', (route) => route.fulfill({ json: { message: 'logged out' } }))
  await page.route('**/api/cloud/auth/signout', (route) => route.fulfill({ json: { signed_out: true } }))
  await page.route('**/api/cloud/billing', (route) => route.fulfill({ json: { state: 'trial', billing_email: 'owner@example.test', workspaces_used: 1, plan: { name: 'Starter', currency: 'KES', monthly_price_minor: 0 }, invoices: [] } }))
  await page.route('**/api/v1/system/views', (route) => route.fulfill({ json: { data: [] } }))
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
    if (route.request().method() === 'GET') return route.fulfill({ json: { data: [] } })
    const doctype = new URL(route.request().url()).pathname.split('/').at(-1)
    return route.fulfill({ status: route.request().method() === 'POST' ? 201 : 200, json: { data: { name: `demo-${doctype}` } } })
  })
  await page.goto('/s/site-test/forms')
  await expect(page.getByRole('button', { name: /Forms/, exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Storefront', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Storefront', exact: true })).toBeVisible()
}

async function mockPublishedStorefront(page: Page) {
  const config = await page.evaluate(() => JSON.parse(localStorage.getItem('hoja-storefront-settings-v1') || 'null') as {
    slug: string; business_name: string; business_kind: string; hero: Record<string, string>; copy: Record<string, string>; published?: boolean
    products: Array<{ id: string; name: string; description: string; image?: string; available: boolean; packs: Array<{ id: string; label: string; price: string; available: boolean }> }>
    flows: Array<{ id: string; type: string; title: string; description: string; confirmation: string; enabled: boolean; fields: unknown[] }>
  })
  const data: Record<string, Array<Record<string, unknown>>> = {
    'Storefront Settings': [{ name: 'settings', business_name: config.business_name, storefront_slug: config.slug, business_kind: config.business_kind, brand_color: '#0F0F12', hero_eyebrow: config.hero.eyebrow, hero_title: config.hero.title, hero_description: config.hero.description, hero_action: config.hero.action, catalogue_eyebrow: config.copy.catalogue_eyebrow, catalogue_title: config.copy.catalogue_title, bag_title: config.copy.bag_title, checkout_title: config.copy.checkout_title, status: 'published' }],
    'Storefront Product': config.products.map((product, index) => ({ name: `product-${index}`, product_id: product.id, product_name: product.name, description: product.description, image: product.image, available: product.available, pack_sizes_json: JSON.stringify(product.packs), sort_order: (index + 1) * 10, status: 'published' })),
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

test('draft storefront preview follows current settings and blocks checkout submission', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 960 })
  await openWorkspace(page)
  await page.locator('details.store-hero-editor').first().locator('summary').click()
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
  await page.screenshot({ path: 'test-results/hoja-storefront-draft-preview.png', fullPage: true })
  await page.getByRole('button', { name: 'Add 1 litre bottle Fresh whole milk' }).click()
  await page.getByLabel('Your name').fill('Preview customer')
  await page.getByLabel('Phone number').fill('+254700000000')
  await page.getByLabel('Pickup or delivery').selectOption('Pickup')
  await page.getByRole('button', { name: /Place order/ }).click()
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

test('dairy checkout sends an idempotent order request and only confirms the backend reference', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 960 })
  await openWorkspace(page)
  const engineWrites: Array<{ url: string; body: string }> = []
  page.on('request', (request) => {
    if (['POST', 'PUT'].includes(request.method()) && (request.url().includes('/api/v1/resource/') || request.url().includes('/api/v1/system/doctype'))) engineWrites.push({ url: request.url(), body: request.postData() || '' })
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
  await page.getByRole('button', { name: 'Publish storefront' }).click()
  await expect(page.getByText('Storefront content published to Engine. Cloud hostname assignment is not configured yet.')).toBeVisible()
  expect(engineWrites.filter((write) => write.url.includes('/api/v1/system/doctype')).length).toBeGreaterThanOrEqual(5)
  expect(engineWrites.some((write) => write.url.includes('Storefront%20Settings') && write.body.includes('DAIRY FROM OUR FARM'))).toBeTruthy()
  expect(engineWrites.some((write) => write.url.includes('Storefront%20Product') && write.body.includes('Fresh whole milk'))).toBeTruthy()
  expect(engineWrites.some((write) => write.url.includes('Customer%20Flow') && write.body.includes('product_order'))).toBeTruthy()
  const storeLink = (await page.locator('.store-published-link a').getAttribute('href'))!
  expect(storeLink).toContain('/s/site-test/shop/milk-house')
  await page.evaluate(() => { const key = 'hoja-storefront-settings-v1'; const data = JSON.parse(localStorage.getItem(key)!); data.products[1].available = false; localStorage.setItem(key, JSON.stringify(data)) })
  await mockPublishedStorefront(page)
  await page.goto(storeLink)
  await expect(page.getByRole('heading', { name: 'Milk and dairy', exact: true })).toBeVisible()
  await expect(page.getByText('1 of 2 products')).toBeVisible()
  await page.getByLabel('Filter by availability').selectOption('all')
  await expect(page.getByRole('heading', { name: 'Creamy yoghurt' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add 500 g jar Creamy yoghurt' })).toBeDisabled()
  await page.getByLabel('Filter by availability').selectOption('available')
  await page.evaluate(() => { const key = 'hoja-storefront-settings-v1'; const data = JSON.parse(localStorage.getItem(key)!); data.products[1].available = true; localStorage.setItem(key, JSON.stringify(data)) })
  await mockPublishedStorefront(page)
  await page.reload()
  await page.screenshot({ path: 'test-results/hoja-storefront-customer.png', fullPage: true })
  await page.getByRole('searchbox', { name: 'Search products or pack sizes' }).fill('500 ml')
  await expect(page.getByRole('heading', { name: 'Fresh whole milk' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Creamy yoghurt' })).toHaveCount(0)
  await page.getByRole('searchbox', { name: 'Search products or pack sizes' }).fill('no such product')
  await expect(page.getByRole('heading', { name: 'No matching products' })).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await page.locator('.hoja-price-filter summary').click()
  await page.getByLabel('Minimum price in KSh').fill('130')
  await page.getByLabel('Maximum price in KSh').fill('180')
  await expect(page.getByRole('heading', { name: 'Fresh whole milk' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Creamy yoghurt' })).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await page.getByRole('button', { name: 'Add 1 litre bottle Fresh whole milk' }).click()
  await expect(page.getByRole('status')).toContainText('added to your bag')
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.getByRole('link', { name: /Review bag · 1 items/ })).toBeVisible()
  await page.screenshot({ path: 'test-results/hoja-storefront-mobile-bag.png', fullPage: true })
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 390)
  await page.getByLabel('Your name').fill('Asha Demo')
  await page.getByLabel('Phone number').fill('+254700000000')
  await page.getByLabel('Pickup or delivery').selectOption('Pickup')
  let submittedOrder: Record<string, unknown> | null = null
  let idempotencyKey = ''
  await page.route('**/api/v1/public/resource/Sales%20Order', async (route) => {
    submittedOrder = route.request().postDataJSON() as Record<string, unknown>
    idempotencyKey = route.request().headers()['idempotency-key'] || ''
    await route.fulfill({ status: 201, json: { data: { reference: 'SO-LOCAL-TEST-1' } } })
  })
  await page.getByRole('button', { name: /Place order/ }).click()
  await expect(page.getByRole('heading', { name: 'Thank you for your order.' })).toBeVisible()
  await expect(page.getByText('Reference: SO-LOCAL-TEST-1')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Back to storefront' })).toHaveAttribute('href', '/s/site-test/shop/milk-house')
  expect(submittedOrder).toMatchObject({ reference: expect.stringMatching(/^PENDING-/), items_json: [{ pending: true }], total: 0, flow_id: 'product-order', flow_version: 1, cart_json: [{ product_id: 'whole-milk', pack_size_id: '1l', quantity: 1 }], customer_answers_json: { contact_name: 'Asha Demo', contact_phone: '+254700000000', delivery_method: 'Pickup' } })
  expect(idempotencyKey).toBeTruthy()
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
  await page.getByRole('button', { name: 'Publish storefront' }).click()
  await expect(page.getByRole('button', { name: 'Update storefront' })).toBeVisible()
  await page.getByRole('button', { name: 'Update storefront' }).click()
  await expect(page.getByText('Storefront content published to Engine. Cloud hostname assignment is not configured yet.')).toBeVisible()
  expect(records.get('Customer Flow')).toHaveLength(1)
})

test('bakery custom request submits the published flow answers and confirms the backend reference', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 960 })
  await openWorkspace(page)
  await page.getByRole('button', { name: 'Bakery' }).click()
  await page.getByRole('button', { name: 'Publish storefront' }).click()
  await expect(page.getByText('Storefront content published to Engine. Cloud hostname assignment is not configured yet.')).toBeVisible()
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
  await page.getByRole('button', { name: 'Send request for a quote' }).click()
  await expect(page.getByRole('heading', { name: 'Request received.' })).toBeVisible()
  await expect(page.getByText('Reference: CR-LOCAL-TEST-1')).toBeVisible()
  expect(submittedRequest).toMatchObject({ flow_id: 'cake-request', flow_version: 1, request_data_json: { size: '8–12 servings', flavour: 'Vanilla', design: 'Garden flowers in soft green and cream', event_date: '2027-06-12', ready_by: '14:00', delivery_method: 'Pickup', contact_name: 'Asha Demo', contact_phone: '+254700000000' } })
  expect(idempotencyKey).toBeTruthy()
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 390)
})
