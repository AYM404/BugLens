import { test, expect } from '@playwright/test'

for (const colorScheme of ['dark', 'light']) {
  test(
    'Reduced motion, layout and literal names in ' + colorScheme,
    async ({ page }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      await page.addInitScript(() => {
        const profile = 'CompetitiveProgrammingRegionalFinalsTeam42'
        const data = Array.from({ length: 10001 }, (_, i) => ({
          id: String(i),
          problem: i
            ? 'Problem ' + i
            : '<b>Boundary case</b>' + 'MaximumIndependentSet'.repeat(7),
          date: '2026-01-01',
          verdict: i ? 'AC' : 'WA',
          elapsed: 12345,
          topic: 'Graphs',
          contest: '',
        }))
        localStorage.setItem('codetrace', JSON.stringify({ profile, data }))
      })
      await page.goto('/')
      await expect(page.locator('.metricvalue').first()).toHaveText('10000')
      const note = page.locator('.notice.preview')
      await expect(note).toContainText('<b>Boundary case</b>')
      await expect(note.locator('b')).toHaveCount(0)
      for (const width of [1440, 768, 390, 320]) {
        await page.setViewportSize({ width, height: 844 })
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBe(width)
        expect(await page.evaluate(() => document.getAnimations().length)).toBe(
          0,
        )
      }
    },
  )
}
test('Overview animation finishes with the real values and leaves cards operable', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  await page.evaluate(() => {
    window.sawCount = false
    const observer = new MutationObserver((entries) => {
      if (entries.some((x) => x.target.matches('.metricvalue'))) {
        window.sawCount = true
        observer.disconnect()
      }
    })
    observer.observe(document.body, {
      attributes: true,
      subtree: true,
      attributeFilter: ['data-count'],
    })
  })
  await page.getByRole('button', { name: 'Load sample data' }).click()
  await expect.poll(() => page.evaluate(() => window.sawCount)).toBe(true)
  await expect(page.locator('.metricvalue[data-count]')).toHaveCount(0)
  const values = await page.locator('.metricvalue').allTextContents()
  const totals = await page.locator('.legend b').allTextContents()
  expect(values[2]).toBe(totals[1])
  expect(values[1]).toBe(
    Number(
      (
        (100 * Number(totals[0])) /
        (Number(totals[0]) + Number(totals[1]))
      ).toFixed(1),
    ) + '%',
  )
  expect(values).toHaveLength(3)
  const edge = page.locator('.trend .spotlight-card__edge')
  await page.locator('.trend h2').hover()
  await expect(edge).toHaveCSS('pointer-events', 'none')
  await expect(edge).toHaveCSS('background-image', /radial-gradient/)
  await page.getByRole('button', { name: 'Chart interval' }).click()
  await page.getByRole('button', { name: 'Monthly' }).click()
  await expect(page.getByRole('button', { name: 'Chart interval' })).toHaveText(
    'Monthly',
  )
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(edge).toHaveCSS('opacity', '0')
})
test('Keyboard chart inspection and filtering at 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.getByRole('button', { name: 'Load sample data' }).click()
  const chart = page.getByRole('group', { name: /Submissions over time/ })
  await chart.focus()
  const tip = chart.getByRole('status')
  const first = await tip.innerText()
  await page.keyboard.press('ArrowRight')
  await expect(tip).not.toHaveText(first)
  await expect(chart).toBeFocused()
  await expect(page.locator('.metricvalue[data-count]')).toHaveCount(0)
  await page.getByRole('button', { name: /^Failed \d+/ }).click()
  await expect(chart.locator('path[stroke]')).toHaveCount(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  )
})

test('Mobile navigation and contest matrix work by keyboard at 320 px', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 620 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.getByRole('button', { name: 'Load sample data' }).click()
  const toggle = page.getByRole('button', { name: 'Toggle navigation' })
  await toggle.press('Enter')
  await expect(page.getByRole('button', { name: 'Close menu' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(toggle).toBeFocused()
  await toggle.press('Enter')
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Mistakes', exact: true })
    .press('Enter')
  const matrix = page.locator('.matrixscroll')
  await expect(matrix).toBeVisible()
  expect(
    await matrix.evaluate((node) => node.scrollWidth <= node.clientWidth),
  ).toBe(true)
  const cell = matrix.locator('.cell:enabled').first()
  await cell.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(cell).toBeFocused()
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
})
test('History steps reflect the current file and support Back without saving', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const click = (name) =>
    page.getByRole('button', { name, exact: true }).click()
  await click('Import data')
  const step = page.locator('[aria-current=step]')
  await expect(step).toContainText('Source')
  await click('CSV / JSON')
  await page.locator('dialog input[type=file]').setInputFiles({
    name: 'round.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('date,problem,verdict\n2025-01-10,Range sum,AC'),
  })
  await click('Preview import')
  await expect(step).toContainText('Preview')
  await expect(
    page.getByRole('button', { name: 'Import and analyze' }),
  ).toBeEnabled()
  await click('Back')
  await expect(step).toContainText('Source')
  await click('Code files')
  await expect(page.locator('.stepper')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.locator('.start')).toBeVisible()
})
test('Summary counts settle without changing totals or adding a report animation', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  await page.getByRole('button', { name: 'Load sample data' }).click()
  const nav = page.getByRole('navigation')
  for (const name of ['Practice', 'Reports']) {
    await nav.getByRole('button', { name, exact: true }).click()
    const counts = page.locator('.smallstats .summary-value')
    await expect(counts).toHaveCount(name === 'Reports' ? 0 : 4)
    const totals = await page.locator('.smallstats strong').allTextContents()
    await expect(page.locator('.summary-value[data-count]')).toHaveCount(0)
    expect(await page.locator('.smallstats strong').allTextContents()).toEqual(
      totals,
    )
  }
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download', exact: true }).click(),
  ])
  const content = await (await download.createReadStream()).toArray()
  expect(Buffer.concat(content).toString()).toContain(
    'Associations do not prove causation.',
  )
})
