import { expect, test, chromium } from '@playwright/test'

test('custom-domain product URL survives client startup using its SSR data', async () => {
  const port = process.env.HOJA_CONTAINER_SMOKE_PORT
  test.skip(!port, 'Run through scripts/smoke-published-storefront-container.sh')
  const origin = `http://shop.example.com:${port}`
  const browser = await chromium.launch({ args: [`--host-resolver-rules=MAP shop.example.com 127.0.0.1`, `--unsafely-treat-insecure-origin-as-secure=${origin}`] })
  try {
    const page = await browser.newPage()
    page.on('pageerror', (error) => console.log(`PAGEERROR ${error.message}`))
    const appAPIRequests: string[] = []
    page.on('request', (request) => {
      if (request.url().includes('/api/cloud/public/storefronts/resolve') || request.url().includes('/api/v1/public/resource/')) appAPIRequests.push(request.url())
    })
    await page.goto(`http://shop.example.com:${port}/products/safaricom-credit--p1`)
    await page.waitForTimeout(500)
    await expect(page).toHaveTitle('Safaricom Credit | Airtime QA')
    await expect(page.getByRole('heading', { name: 'Safaricom Credit' }).first()).toBeVisible()
    await expect(page.getByText('Bamba 100').first()).toBeVisible()
    await expect(page.getByText('Amount charged: KSh 95').first()).toBeVisible()
    const missing = await page.goto(`http://shop.example.com:${port}/products/not-real--missing`)
    expect(missing?.status()).toBe(404)
    await expect(page.getByRole('heading', { name: 'We can’t find that product' })).toBeVisible()
    expect(appAPIRequests).toEqual([])
  } finally {
    await browser.close()
  }
})
