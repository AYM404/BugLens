import { test, expect } from '@playwright/test'
const click = (page, name) =>
  page.getByRole('button', { name, exact: true }).click()
async function open(page, name, code) {
  await page.goto('/')
  await page.locator('nav').getByText('Code review').click()
  await page
    .locator('.review input[type=file]')
    .setInputFiles({ name, mimeType: 'text/plain', buffer: Buffer.from(code) })
  await expect(page.locator('.cm-content')).toContainText(code.split('\n')[0])
}
test('Log all live errors in one attempt, with editable suggestions', async ({
  page,
}) => {
  await open(page, 'streams.cpp', 'int main(){ cout "Hi"; cin x; }')
  await click(page, 'Log problem')
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('[name=problem]')).toHaveValue('streams.cpp')
  await expect(dialog.locator('[name=verdict]')).toHaveValue('CE')
  await expect(dialog.locator('[name=category]')).toHaveValue('1')
  await expect(dialog.locator('textarea')).toHaveValue(
    /Missing <<[\s\S]*Missing >>/,
  )
  await dialog.locator('[name=verdict]').selectOption('AC')
  await expect(dialog.locator('[name=category]')).toHaveCount(0)
  await expect(dialog.locator('textarea')).toHaveValue('')
  await dialog.locator('[name=verdict]').selectOption('CE')
  await dialog.locator('[name=category]').selectOption('2')
  await dialog.locator('[name=problem]').fill('My streams')
  await click(page, 'Save attempt')
  await expect(
    page.getByText('1 submission added', { exact: true }),
  ).toBeVisible()
  await page.reload()
  await click(page, 'Mistakes')
  await page.locator('.subrow.item').first().click()
  await expect(dialog.locator('.edit-form')).toContainText('My streams')
  await expect(dialog.locator('.edit-form')).toContainText('Wrong assumptions')
  await expect(page.getByLabel('Failed code')).toHaveValue(/cout "Hi"/)
  await expect(page.getByLabel('Review notes')).toHaveValue(/Missing <</)
})
test('Runtime errors populate the log, persist and are cleared on input change', async ({
  page,
}) => {
  await open(page, 'index.py', 'values = [1,2]\nprint(values[int(input())])')
  await page.getByLabel('Standard input').fill('7')
  await click(page, 'Run')
  await expect(page.locator('.runstatus')).toHaveText('Runtime error', {
    timeout: 24000,
  })
  await click(page, 'Log problem')
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('[name=verdict]')).toHaveValue('RE')
  await expect(dialog.locator('[name=category]')).toHaveValue('0')
  await expect(dialog.locator('textarea')).toHaveValue(
    /line 2[\s\S]*IndexError/,
  )
  await click(page, 'Close')
  await page.getByLabel('Standard input').fill('8')
  await click(page, 'Log problem')
  await expect(dialog.locator('[name=verdict]')).toHaveValue('')
  await expect(dialog.locator('textarea')).toHaveValue('')
  await click(page, 'Close')
  await click(page, 'Run')
  await expect(page.locator('.runstatus')).toHaveText('Runtime error', {
    timeout: 24000,
  })
  await click(page, 'Log problem')
  await click(page, 'Save attempt')
  await expect(
    page.getByText('1 submission added', { exact: true }),
  ).toBeVisible()
  await page.reload()
  await click(page, 'Mistakes')
  await page.locator('.subrow.item').first().click()
  await expect(dialog.locator('.edit-form')).toContainText('Boundary errors')
  await expect(dialog.locator('.edit-form')).toContainText(
    'Suggested by Code review',
  )
  await expect(page.getByLabel('Review notes')).toHaveValue(/IndexError/)
})
