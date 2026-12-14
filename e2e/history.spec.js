import { test, expect } from '@playwright/test'
test('public preview, test clues, timeline, catalog, sample separation', async ({
  page,
}) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const click = (name) =>
    page.getByRole('button', { name, exact: true }).click()
  const status = Array.from({ length: 6 }, (_, i) => ({
    contestId: 1,
    id: i + 1,
    creationTimeSeconds: 1700000000 + i,
    problem: {
      index: String(i),
      name: 'Q' + i,
      rating: 1400,
      tags: ['math', 'dp'],
    },
    author: { participantType: 'CONTESTANT' },
    relativeTimeSeconds: 20 + i,
    passedTestCount: 2,
    verdict: i ? 'WRONG_ANSWER' : 'OK',
  }))
  await page.route('**/api/history?*', (r) =>
    r.fulfill({
      json: {
        status,
        contests: [
          { id: 1, name: 'Round', phase: 'FINISHED', durationSeconds: 7200 },
        ],
      },
    }),
  )
  await page.route('**/api/rating?*', (r) =>
    r.fulfill({
      json: [{ contestId: 1, oldRating: 900, newRating: 920, rank: 12 }],
    }),
  )
  await page.route('**/api/problems', (r) =>
    r.fulfill({
      json: [
        {
          contestId: 2,
          index: 'A',
          rating: 1500,
          tags: ['dp'],
          name: 'Fresh problem',
        },
      ],
    }),
  )
  await page.goto('/')
  await click('Try a public handle')
  await click('Open public preview')
  await click('Mistakes')
  await expect(page.locator('.recent')).toContainText('WA on test #3')
  await page.locator('.recent').click()
  await expect(page.locator('.edit-form')).toContainText('low confidence')
  await click('Close')
  await click('Contests')
  await expect(page.locator('.ratings')).toContainText('920')
  await page.locator('.rating-plot button').first().click()
  await expect(page.locator('dialog')).toContainText('Rank 12')
  await click('Close')
  await click('Reports')
  await click('Load public problems')
  await expect(page.getByText(/Fresh problem/)).toBeVisible()
  await page.reload()
  await expect(page.locator('.start')).toBeVisible()
  expect(errors).toEqual([])
})
