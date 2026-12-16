import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
const url = pathToFileURL(resolve('BugLens.html')).href
const btn = (root, name) => root.getByRole('button', { name, exact: true })
test('Offline sign-in is disabled, policies and guest work without a network', async ({
  page,
  context,
}) => {
  await context.setOffline(true)
  const calls = []
  page.on('request', (req) => {
    if (/^https?:/.test(req.url())) calls.push(req.url())
  })
  await page.goto(url)
  await expect(page.locator('.start')).toBeVisible()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toHaveCount(0)
  await btn(page, 'Sign in').press('Enter')
  await expect(dialog).toContainText(/offline|not configured/)
  await expect(btn(dialog, 'Sign in')).toBeDisabled()
  await expect(btn(dialog, 'Sign up')).toBeDisabled()
  await expect(dialog.getByLabel('Email', { exact: true })).toBeDisabled()
  for (const name of ['Privacy Policy', 'Terms of Service']) {
    await btn(dialog, name).click()
    await expect(
      dialog.getByRole('heading', { name, exact: true }),
    ).toBeVisible()
    await btn(dialog, 'Back').click()
  }
  await btn(dialog, 'Continue without an account').press('Enter')
  await expect(dialog).toHaveCount(0)
  expect(await context.cookies()).toEqual([])
  expect(calls).toEqual([])
})
test('Retention and confirmed deletion work from the local privacy panel', async ({
  page,
}) => {
  await page.goto(url)
  await btn(page, 'Manage profiles').click()
  await page.getByLabel('New profile name').fill('Test profile')
  await btn(page, 'Start with zero progress').click()
  const dialog = page.getByRole('dialog')
  await btn(page, 'Privacy & data').click()
  await dialog.locator('select').selectOption('30')
  await btn(dialog, 'Save retention period').click()
  await expect(dialog.getByRole('status')).toContainText('first launch')
  await page.reload()
  await btn(page, 'Privacy & data').click()
  await expect(dialog.getByRole('status')).toContainText('first launch')
  await btn(dialog, 'Delete all local data').click()
  await btn(dialog, 'Cancel').click()
  await btn(dialog, 'Return to workspace').click()
  await expect(page.locator('.accounttitle')).toContainText('Test profile')
  await btn(page, 'Privacy & data').click()
  await btn(dialog, 'Delete all local data').click()
  await btn(dialog, 'Permanently delete all data').click()
  await expect(page.locator('.accounttitle')).toContainText('My workspace')
  await btn(page, 'Manage profiles').click()
  await expect(dialog).not.toContainText('Test profile')
})
