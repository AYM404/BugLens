import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
const click = (p, name) =>
  p.getByRole('button', { name, exact: true }).click({ timeout: 3000 })
test('imported failure opens note and code together and saves after reload', async ({
  page,
}) => {
  await page.goto('/')
  await click(page, 'Import data')
  await click(page, 'CSV / JSON')
  await page
    .locator('dialog input[type=file]')
    .setInputFiles({
      name: 'attempt.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(
        'date,problem,verdict,language\n2025-01-02,Example,WA,Python',
      ),
    })
  await click(page, 'Preview import')
  await click(page, 'Import and analyze')
  await click(page, 'Add notes or compare code')
  await page.getByLabel('Review notes').fill('changed divisor')
  await page.getByLabel('Failed code').fill('print(n//2)')
  await page.getByLabel('Accepted code').fill('print(n//3)')
  await click(page, 'Save review')
  await expect(page.getByText(/Review saved/)).toBeVisible()
  await page.reload()
  await click(page, 'Mistakes')
  await page.locator('.subrow.item').first().click()
  await expect(page.getByLabel('Review notes')).toHaveValue('changed divisor')
  await expect(page.locator('.edit-form')).toContainText('floor divisor')
})
const rows = Array.from({ length: 500 }, (_, i) => ({
  id: i + 1,
  contestId: 1,
  author: { participantType: 'PRACTICE' },
  creationTimeSeconds: 1700000000 + i,
  problem: { index: 'A', name: 'Example' },
  verdict: 'WRONG_ANSWER',
  passedTestCount: 2,
}))
for (const direct of [false, true])
  test(
    'pages through 501 rows ' + (direct ? 'standalone' : 'server'),
    async ({ page }) => {
      const offsets = []
      await page.route('**/api/**', (r) => {
        const url = new URL(r.request().url())
        const history = /history|user.status/.test(url.pathname)
        const from = Number(url.searchParams.get('from') || 1)
        if (history) offsets.push(from)
        const status = from === 1 ? rows : [{ ...rows[0], id: 501 }]
        return r.fulfill({
          headers: { 'Access-Control-Allow-Origin': '*' },
          json: direct
            ? { status: 'OK', result: history ? status : [] }
            : history
              ? { status, contests: [] }
              : [],
        })
      })
      await page.goto(
        direct ? pathToFileURL(resolve('CodeTrace.html')).href : '/',
      )
      await click(page, 'Try a public handle')
      await expect(page.getByText(/Ready to analyze 501/)).toBeVisible({
        timeout: 12000,
      })
      expect(offsets).toEqual([1, 501])
    },
  )
test('cancel stops the import without saving partial history', async ({
  page,
}) => {
  await page.route('**/api/history*', (r) =>
    r.fulfill({ json: { status: rows, contests: [] } }),
  )
  await page.goto('/')
  await click(page, 'Try a public handle')
  await expect(page.getByRole('status').filter({ hasText: /500/ })).toBeVisible(
    { timeout: 2500 },
  )
  await click(page, 'Cancel import')
  await expect(page.getByText(/Import cancelled/)).toBeVisible()
  await page.reload()
  await expect(page.locator('.start')).toBeVisible()
})
