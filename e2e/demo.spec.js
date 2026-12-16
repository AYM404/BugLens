import { test, expect } from '@playwright/test'
test('preview is disposable, navigable, and works on mobile', async ({
  page,
}) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  const click = (name) =>
    page.getByRole('button', { name, exact: true }).click()
  await click('Load sample data')
  await expect(page.locator('.preview')).toContainText('Sample data')
  for (const [width, height] of [
    [1920, 1080],
    [1440, 900],
    [1366, 768],
    [1024, 768],
    [768, 1024],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    for (const name of [
      'Overview',
      'Mistakes',
      'Tests',
      'Practice',
      'Reports',
      'Code review',
    ]) {
      if (width <= 970) await click('Toggle navigation')
      await page
        .locator('nav')
        .getByRole('button', { name, exact: true })
        .click()
      await page.waitForTimeout(230)
      if (process.env.BUGLENS_SCREENSHOT && width === 1440 && name === 'Overview')
        await page.screenshot({
          path: 'docs/dashboard.png',
          animations: 'disabled',
          fullPage: true,
        })
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width)
      if (name === 'Reports' && width === 1440) {
        const [d] = await Promise.all([
          page.waitForEvent('download'),
          click('Mistake DNA · PNG'),
        ])
        expect(d.suggestedFilename()).toBe('BugLens-DNA.png')
      }
    }
  }
  await click('Clear preview')
  await expect(page.locator('.start')).toBeVisible()
  expect(errors).toEqual([])
})
