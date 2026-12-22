import { expect, test } from '@playwright/test'

async function completeSignupForm(page: import('@playwright/test').Page) {
  await page.goto('/signup')
  await page.getByLabel('Owner name').fill('Mina Achieng')
  await page.getByLabel('Work email').fill('mina@example.test')
  await page.getByLabel('Password').fill('a-secure-passphrase-28')
  await page.getByLabel('Workspace name').fill('Mina Research')
  await page.getByLabel('Product research').check()
  await page.getByLabel(/I understand that my account details/).check()
}

test('Hoja signup sends supported product and use-case fields only to Cloud', async ({ page }) => {
  let sent: Record<string, unknown> | null = null
  await page.route('**/api/cloud/signup', async (route) => {
    sent = route.request().postDataJSON() as Record<string, unknown>
    await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ status: 'verification_required' }) })
  })
  const nonCloudRequests: string[] = []
  page.on('request', (request) => { if (new URL(request.url()).pathname.startsWith('/api/') && !new URL(request.url()).pathname.startsWith('/api/cloud/')) nonCloudRequests.push(new URL(request.url()).pathname) })
  await completeSignupForm(page)
  await page.getByRole('button', { name: 'Create Hoja workspace' }).click()
  await expect(page.getByRole('heading', { name: 'One quick step.' })).toBeVisible()
  expect(sent).toMatchObject({ product_id: 'hoja', full_name: 'Mina Achieng', email: 'mina@example.test', organization_name: 'Mina Research', business: { use_case: 'research', starter_choice: 'feedback', team_size: '' } })
  expect(sent).not.toHaveProperty('template_selection')
  expect(nonCloudRequests).toEqual([])
  await expect(page.getByText(/Cloud recorded your use case, first-form choice, and team size/)).toBeVisible()
})

test('signup displays a Cloud validation refusal without claiming account creation', async ({ page }) => {
  await page.route('**/api/cloud/signup', (route) => route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'invalid_setup_choice', message: 'Choose a supported use case, starter, or team size.' }) }))
  await completeSignupForm(page)
  await page.getByRole('button', { name: 'Create Hoja workspace' }).click()
  await expect(page.getByRole('alert')).toContainText('Choose a supported use case, starter, or team size.')
  await expect(page.getByRole('heading', { name: /Ask better questions/ })).toBeVisible()
})

test('signup can safely check pending provisioning with the same idempotency key', async ({ page }) => {
  const keys: Array<string | undefined> = []
  let tries = 0
  await page.route('**/api/cloud/signup', async (route) => {
    keys.push(route.request().headers()['idempotency-key'])
    tries++
    await route.fulfill(tries === 1
      ? { status: 202, contentType: 'application/json', body: JSON.stringify({ status: 'provisioning', stage: 'preparing_workspace' }) }
      : { status: 201, contentType: 'application/json', body: JSON.stringify({ status: 'verification_required' }) })
  })
  await completeSignupForm(page)
  await page.getByRole('button', { name: 'Create Hoja workspace' }).click()
  await expect(page.getByRole('heading', { name: 'Cloud is preparing your workspace.' })).toBeVisible()
  await page.getByRole('button', { name: 'Check setup now' }).click()
  await expect(page.getByRole('heading', { name: 'One quick step.' })).toBeVisible()
  expect(tries).toBe(2)
  expect(keys[0]).toBeTruthy()
  expect(keys[1]).toBe(keys[0])
})

test('signup automatically checks pending provisioning with the same idempotency key', async ({ page }) => {
  const keys: Array<string | undefined> = []
  let tries = 0
  await page.route('**/api/cloud/signup', async (route) => {
    keys.push(route.request().headers()['idempotency-key'])
    tries++
    await route.fulfill(tries === 1
      ? { status: 202, contentType: 'application/json', body: JSON.stringify({ status: 'provisioning', stage: 'preparing_workspace' }) }
      : { status: 201, contentType: 'application/json', body: JSON.stringify({ status: 'verification_required' }) })
  })
  await completeSignupForm(page)
  await page.getByRole('button', { name: 'Create Hoja workspace' }).click()
  await expect(page.getByRole('heading', { name: 'Cloud is preparing your workspace.' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'One quick step.' })).toBeVisible({ timeout: 10_000 })
  expect(tries).toBe(2)
  expect(keys[1]).toBe(keys[0])
})

test('duplicate email provides a clear recovery path', async ({ page }) => {
  await page.route('**/api/cloud/signup', (route) => route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: 'email already exists' }) }))
  await completeSignupForm(page)
  await page.getByRole('button', { name: 'Create Hoja workspace' }).click()
  await expect(page.getByRole('alert')).toContainText('An account with this email may already exist')
  await expect(page.getByRole('link', { name: 'Already have an account? Sign in' })).toHaveAttribute('href', '/login')
})

test('Hoja login requests and exchanges an audience-bound handoff without putting it in the URL', async ({ page }) => {
  const bodies: Array<{ path: string; body: unknown }> = []
  await page.route('**/api/cloud/auth/signin', async (route) => { bodies.push({ path: new URL(route.request().url()).pathname, body: route.request().postDataJSON() }); await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ tenant_id: 'tenant-abc', product_id: 'hoja', handoff_code: 'one-time-secret-code' }) }) })
  await page.route('**/s/tenant-abc/api/auth/cloud/handoff', async (route) => { bodies.push({ path: new URL(route.request().url()).pathname, body: route.request().postDataJSON() }); await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }) })
  await page.route('**/s/tenant-abc/forms', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<title>Hoja workspace</title>' }))
  await page.goto('/login')
  await page.getByLabel('Email').fill('mina@example.test')
  await page.getByLabel('Password').fill('a-secure-passphrase-28')
  await page.getByRole('button', { name: 'Continue to Hoja' }).click()
  await expect(page).toHaveURL(/\/s\/tenant-abc\/forms$/)
  expect(bodies).toEqual([
    { path: '/api/cloud/auth/signin', body: { email: 'mina@example.test', password: 'a-secure-passphrase-28', product_id: 'hoja' } },
    { path: '/s/tenant-abc/api/auth/cloud/handoff', body: { code: 'one-time-secret-code', audience: 'hoja' } },
  ])
  expect(page.url()).not.toContain('one-time-secret-code')
})

test('Hoja verification clears its fragment before exchanging a one-time code', async ({ page }) => {
  const bodies: Array<{ path: string; body: unknown }> = []
  await page.route('**/api/cloud/auth/email/verify', async (route) => { bodies.push({ path:new URL(route.request().url()).pathname, body:route.request().postDataJSON() }); await route.fulfill({ status:200, contentType:'application/json', body:JSON.stringify({tenant_id:'tenant-verify', product_id:'hoja', handoff_code:'verify-code-once'}) }) })
  await page.route('**/s/tenant-verify/api/auth/cloud/handoff', async (route) => { bodies.push({ path:new URL(route.request().url()).pathname, body:route.request().postDataJSON() }); await route.fulfill({ status:200, contentType:'application/json', body:'{}' }) })
  await page.route('**/s/tenant-verify/forms', (route) => route.fulfill({ status:200, contentType:'text/html', body:'<title>Hoja tenant</title>' }))
  await page.goto('/verify#token=verify-token-once')
  await expect(page).toHaveURL(/\/s\/tenant-verify\/forms$/)
  expect(bodies).toEqual([
    { path:'/api/cloud/auth/email/verify', body:{token:'verify-token-once'} },
    { path:'/s/tenant-verify/api/auth/cloud/handoff', body:{code:'verify-code-once', audience:'hoja'} },
  ])
  expect(page.url()).not.toContain('verify-token-once')
  expect(page.url()).not.toContain('verify-code-once')
})

test('Hoja signup and public respondent fit a 390 by 844 mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/signup')
  await expect(page.getByRole('heading', { name: /Ask better questions/ })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

  const view = {
    name: 'feedback', route: '/forms/feedback', label: 'Customer feedback', source_doctype: 'Form Response', type: 'form', layout: 'single',
    components: [{ id: 'form', type: 'public_form', source_doctype: 'Form Response', bindings: { questions: JSON.stringify([{ id: 'q1', field: 'rating', label: 'How was your experience?', kind: 'rating', required: true }]) } }],
    public_access: { enabled: true, allow_mutations: true, components: ['form'] },
  }
  await page.route('**/api/v1/v?route=*', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { view, components: view.components, is_public: true } }) }))
  await page.goto('/?route=%2Fforms%2Ffeedback')
  await expect(page.getByRole('heading', { name: 'Customer feedback' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})
