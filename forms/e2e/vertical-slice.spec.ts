import { expect, test } from '@playwright/test'

test('admin controls are gated behind workspace sign-in', async ({ page }) => {
  await page.route('**/api/auth/me', (route) => route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: { message: 'Unauthenticated' } }) }))
  await page.goto('/workspace/forms')
  await expect(page.getByRole('heading', { name: 'Sign in to manage forms' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'New form' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: /Sign in to your workspace/ })).toHaveAttribute('href', /workspace\/auth\/login\?returnTo=/)
})

test('developer feedback template asks for the information needed to triage reports', async ({ page }) => {
  await page.route('**/api/auth/me', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { id: 'owner-1' } }) }))
  await page.route('**/api/v1/system/views', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [] }) }))
  await page.goto('/')
  await page.getByRole('button', { name: /Bug reports and ideas/ }).click()
  await expect(page.getByLabel('Form title')).toHaveValue('Developer feedback')
  await expect(page.getByLabel('Question type for What kind of feedback is this?')).toHaveValue('single_choice')
  await expect(page.getByLabel('Question type for Steps to reproduce (if this is a bug)')).toHaveValue('long_text')
  await expect(page.getByLabel('Question type for Browser, operating system, SDK, or version')).toHaveValue('short_text')
  await expect(page.getByLabel('Question type for Email for a follow-up')).toHaveValue('email')
  const showWhen = page.getByLabel('Show condition for Steps to reproduce (if this is a bug)')
  await expect(showWhen).toHaveValue(JSON.stringify(['feedback_type', 'Bug report']))
  await showWhen.selectOption('')
  await expect(showWhen).toHaveValue('')
  await showWhen.selectOption(JSON.stringify(['feedback_type', 'Bug report']))
  await page.getByRole('button', { name: 'Preview', exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Steps to reproduce (if this is a bug)' })).toHaveCount(0)
  await page.getByRole('radio', { name: 'Bug report' }).check()
  const steps = page.getByRole('textbox', { name: 'Steps to reproduce (if this is a bug)' })
  await expect(steps).toBeVisible()
  await steps.fill('Open settings and save')
  await page.getByRole('radio', { name: 'Feature idea' }).check()
  await expect(steps).toHaveCount(0)
  await page.getByRole('radio', { name: 'Bug report' }).check()
  await expect(steps).toHaveValue('')
})

test('customer feedback can branch from a rating and clears answers when hidden', async ({ page }) => {
  await page.route('**/api/auth/me', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { id: 'owner-1' } }) }))
  await page.route('**/api/v1/system/views', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [] }) }))
  await page.goto('/')
  await page.getByRole('button', { name: /Customer feedback/ }).first().click()
  const condition = page.getByLabel('Show condition for What could we do better?')
  await expect(condition.locator('option')).toHaveCount(17)
  await condition.selectOption(JSON.stringify(['overall_rating', 1]))
  await page.getByRole('button', { name: 'Preview', exact: true }).click()
  const feedback = page.getByRole('textbox', { name: 'What could we do better?' })
  await expect(feedback).toHaveCount(0)
  await page.getByRole('button', { name: '1', exact: true }).first().click()
  await expect(feedback).toBeVisible()
  await feedback.fill('The setup took too long')
  await page.getByRole('button', { name: '5', exact: true }).first().click()
  await expect(feedback).toHaveCount(0)
  await page.getByRole('button', { name: '1', exact: true }).first().click()
  await expect(feedback).toHaveValue('')
})

test('product survey template shows the right follow-up for each answer', async ({ page }) => {
  await page.route('**/api/auth/me', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { id: 'owner-1' } }) }))
  await page.route('**/api/v1/system/views', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [] }) }))
  await page.goto('/')
  await page.getByRole('button', { name: /Product survey/ }).click()
  await expect(page.getByLabel('Form title')).toHaveValue('Product survey')
  await page.getByRole('button', { name: 'Preview', exact: true }).click()
  const worked = page.getByRole('textbox', { name: 'What worked well for you?' })
  const improve = page.getByRole('textbox', { name: 'What should we improve?' })
  await page.getByText('Dissatisfied', { exact: true }).click()
  await expect(improve).toBeVisible()
  await expect(worked).toHaveCount(0)
  await page.getByText('Satisfied', { exact: true }).click()
  await expect(worked).toBeVisible()
  await expect(improve).toHaveCount(0)
})

test('public forms collect allowlisted URL context and only prefill enabled fields', async ({ page }) => {
  let submitted: Record<string, unknown> | null = null
  const questions = [
    { id: 'name', field: 'name', label: 'Your name', kind: 'short_text', required: true, url_prefill: true },
    { id: 'goal', field: 'goal', label: 'What do you need?', kind: 'single_choice', required: true, options: ['Setup', 'Invite'], url_prefill: true },
    { id: 'email', field: 'email', label: 'Email', kind: 'email', required: false },
  ]
  await page.route('**/api/v1/v?route=%2Fforms%2Furl-context', async (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { view: { label: 'URL context test', components: [{ type: 'public_form', bindings: { questions: JSON.stringify(questions) } }] } } }) })
    submitted = route.request().postDataJSON() as Record<string, unknown>
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { accepted: true } }) })
  })
  await page.route('**/api/v1/v/forms/analytics?*', (route) => route.fulfill({ status: 202, contentType: 'application/json', body: JSON.stringify({ data: { accepted: true } }) }))
  await page.goto('/?route=%2Fforms%2Furl-context&utm_source=newsletter&utm_campaign=hackathon&locale=en-KE&source=qr-entrance&prefill_name=Asha&prefill_goal=Setup&prefill_email=private%40example.test&email=private%40example.test')
  await expect(page.getByRole('textbox', { name: 'Your name' })).toHaveValue('Asha')
  await expect(page.getByRole('radio', { name: 'Setup' })).toBeChecked()
  await expect(page.getByRole('textbox', { name: 'Email' })).toHaveValue('')
  await page.getByRole('button', { name: /Send response/ }).click()
  await expect.poll(() => submitted).not.toBeNull()
  expect(submitted).toEqual({ answers_json: { __public_form: { answers: { name: 'Asha', goal: 'Setup' }, url_context: { utm_source: 'newsletter', utm_campaign: 'hackathon', source: 'qr-entrance', locale: 'en-KE' } } }, company_website: '' })
})

test('event RSVP publishes a shareable response link', async ({ page }) => {
  await page.route('**/api/auth/me', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { id: 'owner-1' } }) }))
  await page.route(/\/api\/v1\/system\/doctype(?:\?activate=true)?$/, (route) => route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ data: { version_id: 'rsvp-doctype' } }) }))
  await page.route('**/api/v1/system/views', async (route) => {
    if (route.request().method() === 'POST') return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ data: { version_id: 'rsvp-draft' } }) })
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [] }) })
  })
  await page.route('**/api/v1/system/config/versions/rsvp-draft/activate', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { status: 'Active' } }) }))
  await page.route('**/api/v1/v?route=*', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { view: { label: 'Event RSVP', public_access: { enabled: true, allow_mutations: true, components: ['form'] }, components: [{ type: 'public_form', bindings: { questions: '[]' } }] }, public_path_prefix: '/s/tenant-rsvp' } }) }))
  await page.goto('/')
  await page.getByRole('button', { name: /Event RSVP/ }).click()
  await expect(page.getByLabel('Form title')).toHaveValue('Event RSVP')
  await page.getByRole('button', { name: 'Share', exact: true }).click()
  await page.getByRole('button', { name: 'Publish form' }).click()
  await expect(page.getByText('Published and ready to share.')).toBeVisible()
  await expect(page.locator('.link-box span')).toContainText('/s/tenant-rsvp/?route=%2Fforms%2Fevent-rsvp')
})

test('closing a form blocks its public page and links include the tenant path', async ({ page, context }) => {
  let view = {
    name: 'form_customer_feedback', route: '/forms/customer-feedback', label: 'Customer feedback', source_doctype: 'Form Response', type: 'form', layout: 'single',
    components: [{ id: 'form', type: 'public_form', source_doctype: 'Form Response', bindings: { questions: JSON.stringify([{ id: 'nps', field: 'recommend', label: 'How likely are you to recommend us?', kind: 'nps', required: true }]) } }],
    public_access: { enabled: true, allow_mutations: true, components: ['form'] },
  }
  let version = 0
  await context.route('**/api/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname
    const json = (data: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ data }) })
    if (path.endsWith('/api/auth/me')) return json({ id: 'owner-1' })
    if (path.endsWith('/api/v1/system/views') && request.method() === 'GET') return json([view])
    if (path.endsWith('/api/v1/system/views/form_customer_feedback')) {
      if (request.method() === 'GET') return json(view)
      if (request.method() === 'PUT') { view = request.postDataJSON() as typeof view; version++; return json({ version_id: `form-version-${version}` }) }
    }
    if (/\/api\/v1\/system\/config\/versions\/form-version-\d+\/activate$/.test(path)) return json({ status: 'Active' })
    if (path.endsWith('/api/v1/v')) return json({ view, public_path_prefix: '/s/tenant-hoja' })
    return json({ error: { message: `Unexpected request: ${request.method()} ${path}` } }, 404)
  })
  await page.goto('/')
  await page.locator('.saved-form').first().click()
  await page.getByRole('button', { name: 'Share', exact: true }).click()
  await expect(page.locator('.link-box span')).toContainText('/s/tenant-hoja/?route=%2Fforms%2Fcustomer-feedback')
  await page.getByRole('button', { name: 'Stop responses' }).click()
  await expect(page.getByText('Not accepting inputs')).toBeVisible()
  expect(view.public_access.allow_mutations).toBe(false)
  await page.goto('/?route=%2Fforms%2Fcustomer-feedback')
  await expect(page.getByRole('heading', { name: 'This form link is missing its workspace' })).toBeVisible()
  await page.goto('/s/tenant-hoja/?route=%2Fforms%2Fcustomer-feedback')
  await expect(page.getByRole('heading', { name: 'This form is closed' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'How likely are you to recommend us?' })).toHaveCount(0)
})

test('owner publishes a feedback form and an anonymous respondent submits it', async ({ page, context }) => {
  let form: Record<string, unknown> | null = null
  let savedAnswers: Record<string, unknown> | null = null
  let savedContext: Record<string, string> = {}
  let submitIdempotencyKey = ''
  const events: string[] = []
  const eventReceipts = new Set<string>()
  await context.route('**/api/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname
    const json = (data: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ data }) })

    if (path.endsWith('/api/v1/system/views') && request.method() === 'GET') return json([])
    if (/\/api\/v1\/system\/views\/[^/]+$/.test(path) && request.method() === 'GET') return json({}, 404)
    if (path.endsWith('/api/v1/system/doctype') && request.method() === 'POST') return json({ version_id: 'doctype-active', status: 'Active' }, 201)
    if (path.endsWith('/api/v1/system/views') && request.method() === 'POST') {
      form = request.postDataJSON() as Record<string, unknown>
      return json({ version_id: 'view-draft' })
    }
    if (path.endsWith('/api/v1/system/config/versions/view-draft/activate')) return json({ status: 'Active' })
    if (path.endsWith('/api/v1/system/forms/analytics')) return json({ opened: 1, started: 1, submitted: savedAnswers ? 1 : 0, days: [] })
    if (path.endsWith('/api/v1/v/forms/analytics') && request.method() === 'POST') {
      const event = request.postDataJSON() as { event: string; event_id: string }
      const receipt = `${event.event}:${event.event_id}`
      if (!eventReceipts.has(receipt)) { eventReceipts.add(receipt); events.push(event.event) }
      return json({ accepted: true }, 202)
    }
    if (path.endsWith('/api/v1/system/forms/responses') && request.method() === 'GET') {
      const rows = savedAnswers ? [{ id: 'resp-0001', form: 'form_customer_feedback', route: '/forms/customer-feedback', form_version: 'view-active', created_at: '2026-12-21', answers: savedAnswers, url_context: savedContext }] : []
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: rows, meta: { total: rows.length } }) })
    }
    if (/\/api\/v1\/system\/forms\/responses\/[^/]+$/.test(path) && request.method() === 'GET') return json({ id: 'resp-0001', form: 'form_customer_feedback', route: '/forms/customer-feedback', form_version: 'view-active', created_at: '2026-12-21', answers: savedAnswers || {}, url_context: savedContext })
    if (path.endsWith('/api/v1/v') && request.method() === 'GET') {
      if (!form) return json({}, 404)
      return json({ view: form, components: (form.components as unknown[]), is_public: true, public_path_prefix: '/s/tenant-e2e' })
    }
    if (path.endsWith('/api/v1/v') && request.method() === 'POST') {
      submitIdempotencyKey = request.headers()['idempotency-key'] || ''
      const payload = (request.postDataJSON() as { answers_json: { __public_form: { answers: Record<string, unknown>; url_context: Record<string, string> } } }).answers_json.__public_form
      savedAnswers = payload.answers
      savedContext = payload.url_context
      return json({ name: 'FDB-0001', answers_json: savedAnswers })
    }
    return json({})
  })

  await page.goto('/')
  await page.getByRole('button', { name: /Use template/ }).first().click()
  await page.getByRole('button', { name: 'Add question', exact: true }).click()
  const questionLabels = page.locator('.question-label')
  const phoneIndex = await questionLabels.count() - 1
  await questionLabels.nth(phoneIndex).fill('Your phone')
  await page.locator('.q-controls select').nth(phoneIndex).selectOption('phone')
  await page.locator('.q-controls .toggle input').nth(phoneIndex).check()
  await page.getByRole('button', { name: 'Move Your phone up' }).click()
  await page.getByRole('button', { name: 'Add question', exact: true }).click()
  const emailIndex = await questionLabels.count() - 1
  await questionLabels.nth(emailIndex).fill('Your email')
  await page.locator('.q-controls select').nth(emailIndex).selectOption('email')
  await page.locator('.q-controls .toggle input').nth(emailIndex).check()
  await page.getByRole('button', { name: 'Share', exact: true }).click()
  await page.getByRole('button', { name: 'Publish form' }).click()
  await expect(page.getByText('Published and ready to share.')).toBeVisible()
  expect(form?.source_doctype).toBe('Form Response')
  expect((form?.components as Array<{ source_doctype: string }>)[0].source_doctype).toBe('Form Response')
  const savedQuestions = JSON.parse(((form?.components as Array<{ bindings: { questions: string } }>)[0].bindings.questions)) as Array<{ label: string; kind: string }>
  expect(savedQuestions[2]).toMatchObject({ label: 'Your phone', kind: 'phone' })
  expect(savedQuestions[4]).toMatchObject({ label: 'Your email', kind: 'email' })

  const shareText = await page.locator('.link-box span').innerText()
  const shareUrl = new URL(shareText)
  const respondent = await context.newPage()
  await respondent.goto(`${shareUrl.origin}${shareUrl.pathname}?route=${shareUrl.searchParams.get('route')}&utm_source=hackathon&utm_campaign=launch&locale=en-KE`)
  await expect(respondent.getByRole('heading', { name: 'Customer feedback' })).toBeVisible()
  await respondent.getByRole('button', { name: /Send response/ }).click()
  await expect(respondent.getByRole('alert')).toContainText('How was your experience with us? is required.')
  expect(savedAnswers).toBeNull()
  await respondent.getByRole('button', { name: '5', exact: true }).first().click()
  await respondent.getByRole('button', { name: '8', exact: true }).click()
  await respondent.getByLabel('Your phone country').selectOption('KE')
  await respondent.getByRole('textbox', { name: 'Your phone' }).fill('0712345678')
  await respondent.getByLabel('Your email').fill('not-an-email')
  await respondent.getByRole('button', { name: /Send response/ }).click()
  await expect(respondent.getByRole('alert')).toContainText('Enter a valid email address for Your email.')
  await respondent.getByLabel('Your email').fill('respondent@example.test')
  await respondent.getByRole('button', { name: /Send response/ }).click()
  await expect(respondent.getByRole('heading', { name: 'Thank you for sharing.' })).toBeVisible()
  expect(submitIdempotencyKey).toMatch(/^[0-9a-f-]{36}$/i)
  expect(savedAnswers?.['your_phone']).toMatchObject({ country_code: 'KE', e164: '+254712345678' })
  await expect.poll(() => events).toEqual(['opened', 'started'])

  await page.getByRole('button', { name: /Responses/ }).click()
  await expect(page.locator('.metric').nth(0).locator('strong')).toHaveText('1')
  await expect(page.locator('.metric').nth(1).locator('strong')).toHaveText('1')
  await expect(page.locator('.metric').nth(2).locator('strong')).toHaveText('1')
  await page.getByRole('button', { name: /2026-12-21/ }).click()
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Response resp-0001' })).toBeVisible()
  await expect(page.getByText('Campaign source')).toBeVisible()
  await expect(page.getByText('hackathon', { exact: true })).toBeVisible()
  await expect(page.getByText('Responses', { exact: true })).toBeVisible()
})
