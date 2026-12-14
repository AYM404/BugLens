import { test, expect } from '@playwright/test'
test('sandbox compares and prefills notes, timeout stops an infinite loop', async ({
  page,
}) => {
  test.setTimeout(60000)
  const external = []
  page.on('request', (request) => {
    if (
      /^https?:/.test(request.url()) &&
      !request.url().startsWith('http://127.0.0.1:3000/')
    )
      external.push(request.url())
  })
  page.on('pageerror', (e) => console.log(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 150))
  })
  const click = (name) =>
    page.getByRole('button', { name, exact: true }).click()
  await page.goto('/')
  await page.locator('nav').getByText('Code review').click()
  await click('Language')
  await click('Python')
  await page.locator('.cm-content').click()
  await page.keyboard.insertText('print(1)')
  await page.locator('.finder summary').click()
  await page.locator('.finder textarea').fill('print(0)')
  await click('Compare outputs')
  await expect(page.locator('.finder [role=status]')).toHaveText(
    'Outputs differ',
    { timeout: 23000 },
  )
  expect(external).toEqual([])
  await click('Log as mistake')
  await expect(page.locator('dialog textarea')).toHaveValue(/Expected: 0/)
  await expect(page.locator('dialog select[name=category]')).toHaveValue('2')
  await click('Close')
  await page.locator('.cm-content').click()
  await page.keyboard.insertText(' ')
  await expect(page.getByText('Log as mistake', { exact: true })).toHaveCount(0)
  await page.locator('.finder textarea').fill('while True: pass')
  await click('Compare outputs')
  await expect(page.locator('.finder [role=status]')).toContainText(
    'Time limit reached',
    { timeout: 22000 },
  )
})
