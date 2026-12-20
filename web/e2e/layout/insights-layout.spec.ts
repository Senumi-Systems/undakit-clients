import { expect, test, type Locator, type Page } from '@playwright/test'
import { layoutProblems } from './layout-check'
import { mockEngine } from './mock-api'

// Layout guard: the Insights pages and Explore, at every width the app is drawn for, in light and dark, with worst-case
// data and each range and Compare state. It fails on clipped text, overlapping boxes or sideways scroll. The API is mocked,
// so no Engine or Cloud is needed.
const SHOP_PATH = '/workspace/insights/shop'
const SHOP_READY = 'Data as of'
const UNMOCKED = 'unmocked Insights calls'
const WIDTHS = [360, 390, 430, 768, 820, 1024, 1280, 1440]
const THEMES = ['light', 'dark'] as const
const RANGES = ['Today', 'Last 7 days', 'Last 30 days', 'Last 3 months']
const COMPARE = [false, true]
// Shell calls the guard does not mock (navigation extras) are ignored; an unmocked Insights call would leave a page half drawn.
const insightsCalls = (calls: string[]) => calls.filter((call) => /\/api\/v1\/(dashboards|metrics|explore)/.test(call))

interface Open {
  path: string
  width: number
  theme: (typeof THEMES)[number]
  unmocked: string[]
  /** What shows when the page has drawn its data. */
  ready: Locator
}

async function openPage(page: Page, { path, width, theme, unmocked, ready }: Open) {
  await mockEngine(page, unmocked)
  await page.setViewportSize({ width, height: 900 })
  // The app reads its theme preference from localStorage at start; storage errors are caught there too.
  await page.addInitScript(`try { localStorage.setItem('undakit-theme', '${theme}') } catch (error) { void error }`)
  await page.goto(path)
  await expect(ready).toBeVisible()
}

// A native select (before SelectField draws its own list) or the custom trigger: both are picked by label.
async function pickRange(page: Page, range: string) {
  const trigger = page.getByRole('combobox', { name: 'Range' })
  if ((await trigger.evaluate((element) => element.tagName)) === 'SELECT') {
    await trigger.selectOption({ label: range })
  } else {
    await trigger.click()
    await page.getByRole('option', { name: range, exact: true }).click()
  }
}

async function setCompare(page: Page, on: boolean) {
  const box = page.getByRole('checkbox', { name: /Compare/ })
  if ((await box.isChecked()) !== on) await page.locator('label').filter({ hasText: /^Compare/ }).click()
}

async function expectNoFaults(page: Page, where: string) {
  const problems = await layoutProblems(page)
  expect(problems, where).toEqual([])
}

for (const width of WIDTHS) {
  for (const theme of THEMES) {
    test.describe(`${String(width)}px ${theme}`, () => {
      test('dashboard across ranges and Compare', async ({ page }) => {
        const unmocked: string[] = []
        await openPage(page, { path: SHOP_PATH, width, theme, unmocked, ready: page.getByText(SHOP_READY) })
        for (const range of RANGES) {
          for (const compare of COMPARE) {
            await pickRange(page, range)
            await setCompare(page, compare)
            await page.waitForTimeout(150)
            await expectNoFaults(page, `dashboard, ${range}, compare ${String(compare)}`)
          }
        }
        expect(insightsCalls(unmocked), UNMOCKED).toEqual([])
      })

      test('made of panel open, default range and Last 30 days', async ({ page }) => {
        const unmocked: string[] = []
        await openPage(page, { path: SHOP_PATH, width, theme, unmocked, ready: page.getByText(SHOP_READY) })
        await page.getByRole('button', { name: /^Net sales/ }).first().click()
        const panel = page.getByRole('dialog', { name: 'Made of Net sales' })
        await expect(panel).toBeVisible()
        await expect(panel.getByText(/= .* \u2212 Refunds$/)).toBeVisible()
        await page.waitForTimeout(150)
        await expectNoFaults(page, 'made of panel open')
        // The panel covers the page, so it closes before the range changes and opens again on the new range.
        await page.keyboard.press('Escape')
        await expect(panel).toBeHidden()
        await pickRange(page, 'Last 30 days')
        await page.getByRole('button', { name: /^Net sales/ }).first().click()
        await expect(panel).toBeVisible()
        await page.waitForTimeout(150)
        await expectNoFaults(page, 'made of panel open, Last 30 days')
        expect(insightsCalls(unmocked), UNMOCKED).toEqual([])
      })

      test('report picker open', async ({ page }) => {
        await openPage(page, { path: SHOP_PATH, width, theme, unmocked: [], ready: page.getByText(SHOP_READY) })
        await page.getByRole('button', { name: 'Report: Shop insights' }).click()
        await page.waitForTimeout(150)
        await expectNoFaults(page, 'picker open')
      })

      test('Explore empty and picked, across ranges and Compare', async ({ page }) => {
        const unmocked: string[] = []
        await openPage(page, { path: '/workspace/insights/explore', width, theme, unmocked, ready: page.getByRole('combobox', { name: 'Range' }) })
        for (const range of RANGES) {
          for (const compare of COMPARE) {
            await pickRange(page, range)
            await setCompare(page, compare)
            await expectNoFaults(page, `explore empty, ${range}, compare ${String(compare)}`)
          }
        }
        await page.getByRole('button', { name: /^Expenses/ }).first().click()
        await page.waitForTimeout(150)
        for (const range of RANGES) {
          for (const compare of COMPARE) {
            await pickRange(page, range)
            await setCompare(page, compare)
            await expectNoFaults(page, `explore picked, ${range}, compare ${String(compare)}`)
          }
        }
        expect(insightsCalls(unmocked), UNMOCKED).toEqual([])
      })
    })
  }
}
