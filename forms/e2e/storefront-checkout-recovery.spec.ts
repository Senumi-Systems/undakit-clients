import { expect, test, type Page } from '@playwright/test'

const storePath = '/s/site-checkout-test/shop/checkout-mini'
const products = [{
  name: 'credit', product_id: 'mobile-credit', product_slug: 'mobile-credit', product_name: 'Mobile credit',
  description: 'Prepaid mobile credit', brand: 'Safaricom', category: '', available: 1,
  pack_sizes_json: JSON.stringify([{ id: 'ksh-100', label: 'KSh 100 credit', price: 95, available: true }]), status: 'published',
}]
const categoryProducts = [
  { name: 'airtime', product_id: 'airtime', product_slug: 'airtime', product_name: 'Airtime', description: 'Prepaid account top-up.', brand: 'Safaricom', category: 'Mobile', search_terms: 'Bamba, data bundle, airtime voucher', available: 1, pack_sizes_json: JSON.stringify([{ id: 'bamba-100', label: 'Bamba 100 · KSh 100 face value', price: 95, available: true }, { id: 'bamba-200', label: 'Bamba 200 · KSh 200 face value', price: 190, available: true }]), status: 'published' },
  { name: 'tea', product_id: 'tea', product_slug: 'tea', product_name: 'Tea leaves', description: 'Loose leaf black tea.', brand: 'Highland', category: 'Pantry', search_terms: 'breakfast tea', available: 1, pack_sizes_json: JSON.stringify([{ id: 'tea-250', label: '250 g', price: 180, available: true }]), status: 'published' },
  { name: 'bread', product_id: 'bread', product_slug: 'bread', product_name: 'Sourdough loaf', description: 'Fresh baked bread.', brand: 'Oven House', category: 'Bakery', search_terms: 'sourdough', available: 1, pack_sizes_json: JSON.stringify([{ id: 'loaf', label: 'Whole loaf', price: 240, available: true }]), status: 'published' },
  { name: 'honey', product_id: 'honey', product_slug: 'honey', product_name: 'Wildflower honey', description: 'Local honey.', brand: 'Highland', category: 'Pantry', search_terms: 'raw honey', available: 1, pack_sizes_json: JSON.stringify([{ id: 'honey-500', label: '500 g jar', price: 420, available: true }]), status: 'published' },
  { name: 'biscuit', product_id: 'biscuit', product_slug: 'biscuit', product_name: 'Honey biscuits', description: 'Crunchy oat biscuits with local honey.', brand: 'Oven House', category: 'Bakery', search_terms: 'snack, oat cookies', available: 1, pack_sizes_json: JSON.stringify([{ id: 'biscuit-250', label: '250 g pack', price: 210, available: true }]), status: 'published' },
]
const flows = [
  { name: 'order-flow', flow_id: 'order-flow', flow_version: 1, flow_type: 'product_order', title: 'Buy credit', description: 'Place an order.', fields_json: JSON.stringify([
    { id: 'contact_name', label: 'Your name', type: 'text', required: true, helper_text: 'So we know who to reply to.' },
    { id: 'contact_phone', label: 'Phone number', type: 'phone', required: true, helper_text: 'So we can send order updates.' },
    { id: 'delivery_method', label: 'Pickup or delivery', type: 'select', required: true, options: ['Pickup', 'Delivery'], helper_text: 'So we know how to fulfil the order.' },
  ]), status: 'published' },
  { name: 'request-flow', flow_id: 'request-flow', flow_version: 1, flow_type: 'custom_request', title: 'Ask a question', description: 'Tell the store what you need.', confirmation: 'We received your request.', response_expectation: 'within 2 business days', fields_json: JSON.stringify([
    { id: 'details', label: 'What do you need?', type: 'textarea', required: true, helper_text: 'So we can understand what you are asking for.' },
    { id: 'contact_name', label: 'Your name', type: 'text', required: true, helper_text: 'So we know who to reply to.' },
    { id: 'contact_phone', label: 'Phone number', type: 'phone', required: true, helper_text: 'So we can send our reply.' },
  ]), status: 'published' },
]

async function openStore(page: Page, stateForNewPayments: 'pending'|'confirmed'|'failed' = 'pending', catalog = products) {
  const attempts: Array<Record<string, unknown>> = []
  const requests: Array<Record<string, unknown>> = []
  const orders = new Map<string, string>()
  const capabilities = new Map<string, 'pending'|'confirmed'|'failed'>()
  let paymentState = stateForNewPayments
  let statusChecks = 0
  let attemptNumber = 0
  await page.addInitScript(() => localStorage.removeItem('hoja.storefront.analytics.queue.v1'))
  await page.route('**/api/v1/public/resource/**', async (route) => {
    const request = route.request()
    const doctype = decodeURIComponent(new URL(request.url()).pathname.split('/').at(-1) || '')
    if (request.method() === 'GET') {
      const data = doctype === 'Storefront Settings'
        ? [{ name: 'settings', business_name: 'Checkout Mini', storefront_slug: 'checkout-mini', contact_email: 'shop@example.test', status: 'published' }]
        : doctype === 'Storefront Product' ? catalog
          : doctype === 'Customer Flow' ? flows : []
      return route.fulfill({ json: { data } })
    }
    const body = request.postDataJSON() as Record<string, unknown>
    if (doctype === 'Checkout Attempt') {
      attemptNumber += 1
      const sourceId = `attempt-${attemptNumber}`
      attempts.push({ ...body, sourceId })
      const purchaseToken = String(body.purchase_token)
      if (!orders.has(purchaseToken)) orders.set(purchaseToken, String(body.purchase_reference))
      return route.fulfill({ status: 201, json: { data: { name: sourceId, reference: `CHK-${sourceId}`, sales_order_id: `order-${purchaseToken}` } } })
    }
    if (doctype === 'Customer Request') {
      requests.push(body)
      return route.fulfill({ status: 201, json: { data: { name: 'request-1', reference: 'REQ-request-1' } } })
    }
    return route.fulfill({ status: 405, json: { error: 'unsupported' } })
  })
  await page.route('**/api/v1/v/checkout', async (route) => {
    const body = route.request().postDataJSON() as { source_id?: string }
    const capability = `${String(body.source_id || '').replace(/\W/g, '').padEnd(64, '0').slice(0, 64)}`
    capabilities.set(capability, paymentState)
    return route.fulfill({ status: 202, json: { data: { capability, state: 'pending' } } })
  })
  await page.route('**/api/v1/v/checkout/status', async (route) => {
    statusChecks += 1
    const body = route.request().postDataJSON() as { capability?: string }
    return route.fulfill({ json: { data: { state: capabilities.get(String(body.capability)) || 'pending' } } })
  })
  await page.goto(storePath)
  await expect(page.getByText('Checkout Mini', { exact: true })).toBeVisible()
  return { attempts, requests, orders, statusCheckCount: () => statusChecks, setPaymentState: (state: 'pending'|'confirmed'|'failed') => { paymentState = state; for (const capability of capabilities.keys()) capabilities.set(capability, state) } }
}

async function addAndFillOrder(page: Page) {
  await page.getByRole('button', { name: 'Add KSh 100 credit Mobile credit' }).click()
  await expect(page.getByRole('heading', { name: 'Your order details' })).toBeVisible()
  await page.getByLabel('Your name').fill('Example Customer')
  await page.getByLabel('Phone number').fill('0712345678')
  await page.getByLabel('Pickup or delivery').selectOption('Pickup')
}

test('catalogue cards stay compact and open a larger product view', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await openStore(page, 'pending', categoryProducts)

  const grid = page.locator('.hoja-product-grid')
  const card = page.locator('.hoja-product').first()
  await expect(card).toBeVisible()
  const desktopCardWidth = await card.evaluate((element) => element.getBoundingClientRect().width)
  expect(desktopCardWidth).toBeLessThanOrEqual(240)

  await page.setViewportSize({ width: 390, height: 844 })
  const columnCount = await grid.evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(' ').length)
  expect(columnCount).toBe(2)
  const cardWidth = await card.evaluate((element) => element.getBoundingClientRect().width)

  await page.locator('.hoja-product-art').first().click()
  const detailArt = page.locator('.hoja-detail-art')
  await expect(detailArt).toBeVisible()
  const detailWidth = await detailArt.evaluate((element) => element.getBoundingClientRect().width)
  expect(detailWidth).toBeGreaterThan(cardWidth)
})

test('checkout reviews amount and recipient before prompt and resumes the same pending order after reload', async ({ page }) => {
  const harness = await openStore(page, 'pending')
  await expect(page.getByRole('searchbox', { name: 'Search products, brands, or options' })).toHaveCount(0)
  await expect(page.getByLabel('Sort products')).toHaveCount(0)
  await expect(page.getByLabel('Filter by availability')).toHaveCount(0)
  await expect(page.locator('.hoja-price-filter')).toHaveCount(0)
  await addAndFillOrder(page)
  await page.getByRole('button', { name: /Continue to payment/ }).click()
  await expect(page.getByRole('heading', { name: 'Check these details before the prompt.' })).toBeVisible()
  await expect(page.getByText('KSh 95', { exact: true })).toBeVisible()
  await expect(page.getByText('0712345678', { exact: true })).toBeVisible()
  expect(harness.attempts).toHaveLength(1)
  const journey = await page.evaluate(() => {
    const events = JSON.parse(localStorage.getItem('hoja.storefront.analytics.queue.v1') || '[]') as Array<{ event: string; properties: { journey_id?: string } }>
    return Object.fromEntries(['add_to_bag', 'checkout_started', 'order_submitted'].map((name) => [name, events.find((event) => event.event === name)?.properties.journey_id]))
  })
  expect(journey.add_to_bag).toBeTruthy()
  expect(journey.checkout_started).toBe(journey.add_to_bag)
  expect(journey.order_submitted).toBe(journey.add_to_bag)
  const checkoutEvent = await page.evaluate(() => {
    const events = JSON.parse(localStorage.getItem('hoja.storefront.analytics.queue.v1') || '[]') as Array<{ event: string; properties: Record<string, unknown> }>
    return events.find((event) => event.event === 'checkout_started')
  })
  expect(checkoutEvent?.properties).toMatchObject({ flow_type: 'order', store_shape: 'single_product', field_count: 3, step_count: 3, device_class: 'desktop' })
  expect(JSON.stringify(checkoutEvent)).not.toContain('Example Customer')
  expect(JSON.stringify(checkoutEvent)).not.toContain('0712345678')
  await page.getByRole('button', { name: 'Send M-Pesa prompt' }).click()
  await expect(page.getByRole('heading', { name: 'Approve the payment request.' })).toBeVisible()
  const reference = await page.locator('.hoja-payment-summary b').first().innerText()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Approve the payment request.' })).toBeVisible()
  await expect(page.locator('.hoja-payment-summary b').first()).toHaveText(reference)
  expect(harness.attempts).toHaveLength(1)
  harness.setPaymentState('confirmed')
  await page.getByRole('button', { name: 'Check payment status' }).click()
  await expect(page.getByRole('heading', { name: 'Your order is being prepared.' })).toBeVisible()
  await expect(page.getByText('Order reference:')).toBeVisible()
  expect(harness.orders.size).toBe(1)
})

test('required checkout validation preserves entered details and focuses the invalid field', async ({ page }) => {
  await openStore(page)
  await page.getByRole('button', { name: 'Add KSh 100 credit Mobile credit' }).click()
  await page.getByLabel('Your name').fill('Example Customer')
  await page.getByLabel('Phone number').fill('0712345678')
  await page.getByRole('button', { name: 'Increase Mobile credit' }).click()
  await expect(page.getByLabel('Your name')).toHaveValue('Example Customer')
  await expect(page.getByLabel('Phone number')).toHaveValue('0712345678')
  await expect(page.getByText('Product total').locator('..')).toContainText('KSh 190')
  const fulfilment = page.getByLabel('Pickup or delivery')
  await page.getByRole('button', { name: /Continue to payment/ }).click()
  await expect(page.getByLabel('Your name')).toHaveValue('Example Customer')
  await expect(page.getByLabel('Phone number')).toHaveValue('0712345678')
  await expect.poll(() => fulfilment.evaluate((element) => document.activeElement === element)).toBe(true)
  await expect(page.getByRole('heading', { name: 'Your order details' })).toBeVisible()
})

test('failed payment can retry with a changed phone on the same order reference', async ({ page }) => {
  const harness = await openStore(page, 'failed')
  await addAndFillOrder(page)
  await page.getByRole('button', { name: /Continue to payment/ }).click()
  await page.getByRole('button', { name: 'Send M-Pesa prompt' }).click()
  await expect(page.getByRole('heading', { name: 'That payment did not go through.' })).toBeVisible({ timeout: 6000 })
  const originalReference = await page.locator('.hoja-reference').innerText()
  await page.getByLabel('Phone number for the next prompt').fill('0722000111')
  await page.getByRole('button', { name: 'Try payment again' }).click()
  await expect(page.getByRole('heading', { name: 'Check these details before the prompt.' })).toBeVisible()
  expect(harness.attempts).toHaveLength(2)
  expect(harness.attempts[1].purchase_token).toBe(harness.attempts[0].purchase_token)
  expect(harness.attempts[1].purchase_reference).toBe(harness.attempts[0].purchase_reference)
  expect(harness.attempts[1].customer_answers_json).toMatchObject({ contact_phone: '0722000111' })
  expect(await page.locator('.hoja-payment-summary').innerText()).toContain(originalReference.replace('Order reference: ', ''))
  expect(harness.orders.size).toBe(1)
})

test('request started from a product carries the option and confirms a follow-up reference', async ({ page }) => {
  const harness = await openStore(page)
  await page.getByRole('button', { name: 'Ask about this item' }).click()
  await expect(page.getByRole('heading', { name: 'Ask a question' })).toBeVisible()
  await expect(page.locator('.hoja-request-context').getByText('KSh 100 credit', { exact: true })).toBeVisible()
  await page.getByLabel('What do you need?').fill('Can you confirm when this credit is available?')
  await page.getByLabel('Your name').fill('Example Customer')
  await page.getByLabel('Phone number').fill('0712345678')
  await page.getByRole('button', { name: 'Send request' }).click()
  await expect(page.getByRole('heading', { name: 'Request received.' })).toBeVisible()
  await expect(page.getByText('REQ-request-1')).toBeVisible()
  await expect(page.getByText(/within 2 business days/)).toBeVisible()
  expect(harness.requests).toHaveLength(1)
  expect(harness.requests[0].product_context_json).toEqual({ product_id: 'mobile-credit', product_name: 'Mobile credit', pack_size_id: 'ksh-100', pack_label: 'KSh 100 credit' })
  const requestEvent = await page.evaluate(() => {
    const events = JSON.parse(localStorage.getItem('hoja.storefront.analytics.queue.v1') || '[]') as Array<{ event: string; properties: Record<string, unknown> }>
    return events.find((event) => event.event === 'request_submitted')
  })
  expect(requestEvent?.properties).toMatchObject({ flow_type: 'request', store_shape: 'single_product', field_count: 3, step_count: 3, outcome: 'confirmed' })
  expect(JSON.stringify(requestEvent)).not.toContain('Example Customer')
  expect(JSON.stringify(requestEvent)).not.toContain('0712345678')
  expect(JSON.stringify(requestEvent)).not.toContain('Can you confirm when this credit is available?')
})

test('category-driven store search covers brand, merchant terms, denomination, and category recovery', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openStore(page, 'pending', categoryProducts)
  const header = page.locator('.hoja-header')
  await expect(header).toBeVisible()
  await expect.poll(() => header.evaluate((element) => getComputedStyle(element).position)).toBe('sticky')
  await page.evaluate(() => window.scrollTo(0, 600))
  await expect.poll(() => header.evaluate((element) => Math.round(element.getBoundingClientRect().top))).toBe(0)
  const searchBeforeCategories = await page.locator('.hoja-search').evaluate((search) => Boolean(search.compareDocumentPosition(document.querySelector('.hoja-category-nav')!) & Node.DOCUMENT_POSITION_FOLLOWING))
  expect(searchBeforeCategories).toBe(true)
  const categoriesBeforeRefinements = await page.locator('.hoja-category-nav').evaluate((categories) => Boolean(categories.compareDocumentPosition(document.querySelector('.hoja-discovery')!) & Node.DOCUMENT_POSITION_FOLLOWING))
  expect(categoriesBeforeRefinements).toBe(true)
  await expect(page.getByRole('searchbox', { name: 'Search products, brands, or options' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Mobile 1' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Pantry 2' })).toBeVisible()

  const search = page.getByRole('searchbox', { name: 'Search products, brands, or options' })
  for (const term of ['Safaricom', 'Bamba', 'KSh 100', 'data bundle', 'Mobile']) {
    await search.fill(term)
    await search.press('Enter')
    await expect(page.getByRole('heading', { name: 'Airtime', exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Tea leaves' })).toHaveCount(0)
  }

  await search.fill('Bamba')
  await search.press('Enter')
  await page.getByRole('button', { name: 'Mobile 1' }).click()
  await expect(page.getByRole('heading', { name: 'Airtime', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Remove search Bamba' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Remove category Mobile' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('searchbox', { name: 'Search products, brands, or options' })).toHaveValue('Bamba')
  await expect(page.getByRole('button', { name: 'Mobile 1' })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('heading', { name: 'Airtime', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Remove search Bamba' }).click()
  await expect(page.getByRole('button', { name: 'Remove category Mobile' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Airtime', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Remove category Mobile' }).click()
  await search.fill('nothing matches this')
  await expect(page.getByRole('heading', { name: 'No matching products' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Show all products' })).toBeVisible()
  await page.getByRole('button', { name: 'Show all products' }).click()
  await expect(page.getByRole('heading', { name: 'Airtime', exact: true })).toBeVisible()
  const airtimeCard = page.locator('.hoja-product').filter({ hasText: 'Airtime' })
  const productURL = await airtimeCard.getByRole('link', { name: 'View details' }).getAttribute('href')
  expect(new URL(productURL!).pathname).toMatch(/^\/s\/site-checkout-test\/shop\/checkout-mini\/products\//)
  await page.goto(productURL!)
  await expect(page.getByRole('heading', { name: 'Airtime', exact: true })).toBeVisible()
  await expect(page.locator('.hoja-detail-fallback')).toBeVisible()
  await expect(page.getByText('Amount charged:', { exact: false })).toContainText('KSh 95')
  await page.getByRole('radio').nth(1).check()
  await expect(page.getByRole('button', { name: 'Add to bag · KSh 190' })).toBeVisible()
  await expect(page.getByText('Amount charged:', { exact: false })).toContainText('KSh 190')
})

test('payment timeout stays unconfirmed and a later provider result updates the same order', async ({ page }) => {
  await page.clock.install()
  const harness = await openStore(page, 'pending')
  await addAndFillOrder(page)
  await page.getByRole('button', { name: /Continue to payment/ }).click()
  await page.getByRole('button', { name: 'Send M-Pesa prompt' }).click()
  await expect(page.getByRole('heading', { name: 'Approve the payment request.' })).toBeVisible()
  const reference = await page.locator('.hoja-payment-summary b').first().innerText()
  await expect.poll(harness.statusCheckCount).toBeGreaterThan(0)

  for (let poll = 0; poll < 50 && harness.statusCheckCount() < 45; poll += 1) {
    await page.clock.runFor(2_000)
    // Let the intercepted fetch resolve and the async poll loop schedule its
    // next timeout before advancing the fake clock again.
    await page.waitForTimeout(25)
  }
  expect(harness.statusCheckCount()).toBeGreaterThanOrEqual(45)
  await expect(page.getByRole('heading', { name: 'We are still checking your payment.' })).toBeVisible()
  await expect(page.getByText(reference, { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Check payment status' })).toBeEnabled()
  await expect(page.getByRole('heading', { name: /did not go through|payment failed|declined/i })).toHaveCount(0)

  harness.setPaymentState('confirmed')
  await page.getByRole('button', { name: 'Check payment status' }).click()
  await expect(page.getByRole('heading', { name: 'Your order is being prepared.' })).toBeVisible()
  await expect(page.locator('.hoja-reference')).toContainText(reference)
  expect(harness.attempts).toHaveLength(1)
  expect(harness.orders.size).toBe(1)
  const events = await page.evaluate(() => JSON.parse(localStorage.getItem('hoja.storefront.analytics.queue.v1') || '[]') as Array<{ event: string; properties: Record<string, unknown> }>)
  expect(events.map((event) => event.event)).toContain('payment_prompt_sent')
  expect(events.some((event) => event.event === 'payment_state_changed' && event.properties.outcome === 'timed_out')).toBe(true)
  expect(events.map((event) => event.event)).toContain('payment_verified')
  expect(JSON.stringify(events)).not.toContain('0712345678')
  expect(JSON.stringify(events)).not.toContain('Example Customer')
})

test('public storefront checkout stays readable at phone widths', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await openStore(page, 'pending')
  const fitsViewport = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
  expect(await fitsViewport()).toBe(true)
  const bagLink = page.locator('.hoja-header nav a').last()
  await expect(bagLink).toContainText('Bag 0')
  expect(await page.locator('.hoja-header').evaluate((element) => getComputedStyle(element).position)).toBe('sticky')
  const addButton = page.getByRole('button', { name: 'Add KSh 100 credit Mobile credit' })
  expect(await addButton.evaluate((element) => element.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44)

  await addAndFillOrder(page)
  await expect(page.locator('.hoja-cart-line')).toBeVisible()
  expect(await fitsViewport()).toBe(true)
  for (const label of ['Your name', 'Phone number', 'Pickup or delivery']) {
    const control = page.getByLabel(label)
    expect(await control.evaluate((element) => element.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44)
  }
  await page.setViewportSize({ width: 320, height: 720 })
  expect(await fitsViewport()).toBe(true)
})
