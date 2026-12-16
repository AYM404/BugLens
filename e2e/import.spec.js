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
      const cf = page.getByRole('button', { name: 'Codeforces', exact: true })
      if (direct) {
        await expect(cf).toBeDisabled()
        await expect(page.getByText(/handle lookup is offline/)).toBeVisible()
      } else {
        await expect(cf).toBeEnabled()
        await click(page, 'CSV / JSON')
      }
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

test('Web handle preview is explicit, with refreshable section links', async ({
  page,
}) => {
  await page.route('**/api/history?**', (route) =>
    route.fulfill({
      json: {
        status: [
          {
            id: 123,
            contestId: 1,
            verdict: 'WRONG_ANSWER',
            author: { participantType: 'PRACTICE' },
            creationTimeSeconds: 1700000000,
            problem: { name: 'Test problem', index: 'A', tags: ['math'] },
          },
        ],
        contests: [],
      },
    }),
  )
  await page.route('**/api/rating?**', (route) => route.fulfill({ json: [] }))
  await page.goto('/')
  await click(page, 'Try a public handle')
  await page.getByLabel('Codeforces handle').fill('sample')
  await click(page, 'Preview import')
  await expect(page.getByText(/Ready to analyze 1 submission/)).toBeVisible({
    timeout: 10000,
  })
  await click(page, 'Import and analyze')
  await click(page, 'Practice')
  await expect(page).toHaveURL(/#practice$/)
  await page.reload()
  await expect(page).toHaveTitle(/Practice history/)
  await click(page, 'Mistakes')
  await page.goBack()
  await expect(page).toHaveTitle(/Practice history/)
})
test('Privacy restores a backup without duplicating a profile', async ({
  page,
}) => {
  await page.goto('/')
  await click(page, 'Privacy & data')
  await page.getByLabel('Restore BugLens backup').setInputFiles({
    name: 'BugLens-data.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        profiles: [{ key: 'work', profile: 'Imported', data: [], tasks: {} }],
      }),
    ),
  })
  await click(page, 'Restore saved profiles')
  await expect(page.getByText(/Profiles added/)).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Profile and data settings' }),
  ).toContainText('Imported')
  await expect(page.getByText(/Could not restore/)).toHaveCount(0)
  await click(page, 'Restore saved profiles')
  await expect(page.getByText(/No new profiles/)).toBeVisible()
  await page.reload()
  await expect(
    page.getByRole('button', { name: 'Profile and data settings' }),
  ).toContainText('Imported')
})
