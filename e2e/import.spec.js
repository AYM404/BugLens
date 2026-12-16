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
  await page.locator('dialog input[type=file]').setInputFiles({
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
for (const direct of [false, true])
  test(
    'Guest uses local import and cancels preview ' +
      (direct ? 'offline' : 'dev'),
    async ({ page }) => {
      const requests = []
      page.on('request', (r) => {
        if (/codeforces\.com|\/api\//.test(r.url())) requests.push(r.url())
      })
      await page.goto(
        direct ? pathToFileURL(resolve('BugLens.html')).href : '/',
      )
      await click(page, 'Try a public handle')
      await expect(
        page.getByRole('button', { name: 'Codeforces', exact: true }),
      ).toBeDisabled()
      await expect(page.getByText(/handle lookup is offline/)).toBeVisible()
      await page.locator('dialog input[type=file]').setInputFiles('example.csv')
      await click(page, 'Preview import')
      await expect(page.getByText(/Ready to analyze 80/)).toBeVisible()
      await click(page, 'Back')
      await click(page, 'Close')
      await page.reload()
      await expect(page.locator('.start')).toBeVisible()
      expect(requests).toEqual([])
    },
  )
