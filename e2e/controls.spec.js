import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const button = (page, name) => page.getByRole('button', { name, exact: true })
const click = (page, name) => button(page, name).click()
const nav = (page, name) => button(page.locator('nav'), name).click()
test.beforeEach(async ({ page }) => {
  await page.goto(pathToFileURL(resolve('BugLens.html')).href)
})
test('Every example, diagnostics tabs, syntax colors, review download and close', async ({
  page,
}) => {
  test.setTimeout(90000)
  await nav(page, 'Code review')
  const editor = page.locator('.cm-content')
  for (const name of [
    'C++',
    'C',
    'Java',
    'Python',
    'JavaScript',
    'TypeScript',
    'HTML',
    'CSS',
    'SQL',
  ]) {
    await click(page, 'Language')
    await click(page, name)
    await click(page, 'Load example')
    await expect(editor).not.toHaveText('')
    await expect(page.locator('.issues .error')).not.toHaveCount(0)
    await expect(page.locator('.codebar .primary')).toHaveCount(
      ['HTML', 'CSS'].includes(name) ? 0 : 1,
    )
    expect(
      await editor.evaluate(
        (el) =>
          new Set(
            [...el.querySelectorAll('span')].map(
              (s) => getComputedStyle(s).color,
            ),
          ).size,
      ),
    ).toBeGreaterThan(1)
    await click(page, 'Error list')
    await page.locator('.diagnostic').first().click()
    await expect(editor).toBeFocused()
    await click(page, 'Plain English')
    await page.getByRole('button', { name: /^Fix syntax/ }).click()
    await expect(page.locator('.issues .error')).toHaveCount(0)
    if (['C++', 'Java'].includes(name)) {
      await click(page, 'Apply suggestion')
      await expect(page.locator('.totals')).toContainText('0 warnings')
    }
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      click(page, 'Download code review'),
    ])
    expect(download.suggestedFilename()).toMatch(/\.txt$/)
    page.once('dialog', (d) => d.accept())
    await page.locator('.filetabs .active button').last().click()
  }
  await click(page, 'New file')
  await expect(page.locator('.filetabs > div')).toHaveCount(2)
  await page.locator('.filetabs .active button').last().click()
  await expect(page.locator('.filetabs > div')).toHaveCount(1)
})
test('Local profile, help, search, import/export and reset keep markup inert', async ({
  page,
}) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await click(page, 'Manage profiles')
  await page.getByLabel('New profile name').fill('<b>Practice</b>')
  await click(page, 'Start with zero progress')
  await expect(page.locator('.accounttitle')).toContainText('<b>Practice</b>')
  await expect(page.locator('.accounttitle b')).toHaveCount(0)
  await click(page, 'Help and shortcuts')
  await click(page, 'Open code review')
  await expect(page.locator('.review')).toBeVisible()
  await click(page, 'BugLens home')
  await page.keyboard.press('Control+k')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await click(page, 'Settings')
  await click(page, 'Import new history')
  await page.locator('dialog input[type=file]').setInputFiles('example.csv')
  await click(page, 'Preview import')
  await click(page, 'Import and analyze')
  await expect(page.locator('.subtitle')).toContainText('80 submissions')
  await click(page, 'Profile and data settings')
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    click(page, 'Export history as CSV'),
  ])
  expect(download.suggestedFilename()).toMatch(/\.csv$/)
  await click(page, 'Clear my progress')
  await click(page, 'Clear progress')
  await expect(page.locator('.start')).toBeVisible()
  expect(errors).toEqual([])
})
test('HTML stays text, no execution or navigation, invalid file is rejected', async ({
  page,
}) => {
  await nav(page, 'Code review')
  const input = page.locator('.review input[type=file]')
  const file = async (name, body) =>
    input.setInputFiles({
      name,
      mimeType: 'text/plain',
      buffer: Buffer.from(body),
    })
  await file('bad.txt', 'unknown')
  await expect(page.locator('.filetabs')).not.toContainText('bad.txt')
  await file('bad.py', 'a\0b')
  await expect(page.locator('.filetabs')).not.toContainText('bad.py')
  await file(
    'user.html',
    '<h1>Sample</h1><img alt="inline"><button>Submit</button>',
  )
  await expect(page.locator('.cm-content')).toContainText('<h1>Sample</h1>')
  await expect(
    page.locator('.cm-content h1,.cm-content img,.cm-content button'),
  ).toHaveCount(0)
  await expect(page.locator('.runpanel')).toHaveCount(0)
})
