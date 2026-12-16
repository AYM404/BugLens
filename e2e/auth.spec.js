import { test, expect } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { randomUUID, randomInt } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const url = pathToFileURL(resolve('test-results/auth-fixture/local.html')).href
const btn = (p, name) => p.getByRole('button', { name, exact: true })
const email = 'user@example.org'
test.beforeAll(() => {
  test.setTimeout(90000)
  execFileSync(process.execPath, ['tests/auth-build.js'])
})

async function setup(page, mobile = false) {
  const calls = []
  const control = { status: 200, calls }
  const user = {
    id: randomUUID(),
    email,
    factors: [{ id: randomUUID(), status: 'verified', factor_type: 'totp' }],
  }
  const encode = (value) =>
    Buffer.from(JSON.stringify(value)).toString('base64url')
  await page.route(/^https?:/, (route) => {
    const req = route.request(),
      u = new URL(req.url())
    if (
      u.origin !== 'https://buglens-test.supabase.co' ||
      !u.pathname.startsWith('/auth/v1/')
    ) {
      calls.push({ unexpected: true })
      return route.abort()
    }
    const path =
      u.pathname.includes('/factors/') && u.pathname.endsWith('/verify')
        ? 'mfa'
        : u.pathname.split('/').at(-1)
    if (path === 'signup') user.factors = []
    if (path === 'signup') user.user_metadata = req.postDataJSON().data
    calls.push({ path, body: req.postDataJSON(), key: !!req.headers().apikey })
    const json =
      control.status !== 200
        ? { error_code: 'invalid_credentials', msg: 'Rejected' }
        : path === 'challenge'
          ? { id: randomUUID() }
          : path === 'factors'
            ? {
                id: randomUUID(),
                type: 'totp',
                totp: {
                  secret: randomUUID(),
                  qr_code:
                    '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"></svg>',
                },
              }
            : ['token', 'verify', 'mfa'].includes(path) ||
                (path === 'signup' && control.autoConfirm)
              ? {
                  access_token: [
                    encode({ alg: 'HS256' }),
                    encode({
                      exp: Math.floor(Date.now() / 1000) + 3600,
                      aal: path === 'mfa' && !control.low ? 'aal2' : 'aal1',
                    }),
                    encode(randomUUID()),
                  ].join('.'),
                  refresh_token: randomUUID(),
                  expires_in: 3600,
                  token_type: 'bearer',
                  user:
                    path === 'verify' && control.otherUser
                      ? { ...user, id: randomUUID() }
                      : user,
                }
              : ['signup', 'user'].includes(path)
                ? user
                : {}
    return route.fulfill({
      status: control.status,
      json,
      headers: { 'Access-Control-Allow-Origin': '*' },
    })
  })
  await page.goto(url)
  if (mobile) await btn(page, 'Toggle navigation').click()
  await btn(page, 'Sign in').click()
  const d = page.getByRole('dialog')
  await d.getByLabel('Email', { exact: true }).fill(email)
  expect(calls).toEqual([])
  return {
    control,
    user,
    d,
    calls,
    agree: () => d.getByRole('checkbox', { name: /I accept/ }).check(),
  }
}
async function paste(d, length = 8) {
  await expect(d.locator('fieldset input')).toHaveCount(length)
  const code = String(randomInt(0, 10 ** length)).padStart(length, '0')
  await d.getByLabel('Digit 1').evaluate((el, value) => {
    const dt = new DataTransfer()
    dt.setData('text/plain', value)
    el.dispatchEvent(
      new ClipboardEvent('paste', {
        clipboardData: dt,
        bubbles: true,
        cancelable: true,
      }),
    )
  }, code)
  expect(
    await d
      .locator('fieldset input')
      .evaluateAll((nodes) => nodes.map((x) => x.value).join('')),
  ).toBe(code)
  return code
}
test('Password, consent, throttling, user display, no password storage and sign-out', async ({
  page,
}) => {
  const { control, d, calls, agree } = await setup(page)
  const secret = randomUUID(),
    field = d.getByLabel('Password', { exact: true })
  await field.fill(secret)
  await btn(d, 'Show password').click()
  await expect(field).toHaveAttribute('type', 'text')
  await btn(d, 'Hide password').click()
  await btn(d, 'Sign in').click()
  await expect(d.getByRole('alert')).toContainText('Accept')
  expect(calls).toEqual([])
  await agree()
  await d.getByLabel('Remember me').check()
  control.status = 429
  await btn(d, 'Sign in').click()
  await expect(d.getByRole('alert')).toContainText('Too many attempts')
  control.status = 200
  await field.fill(secret)
  await field.press('Enter')
  await expect(d.getByLabel('Digit 1')).toBeVisible()
  expect(await page.evaluate(() => localStorage.length)).toBe(0)
  await paste(d)
  await btn(d, 'Continue').click()
  await secondFactor(d)
  await expect(d.getByText('Opening your workspace')).toBeVisible()
  await expect(d).toHaveCount(0)
  expect(calls.map((x) => x.path)).toEqual([
    'token',
    'token',
    'logout',
    'otp',
    'verify',
    'user',
    'challenge',
    'mfa',
  ])
  expect(calls[1].body.password).toBe(secret)
  expect(
    await page.evaluate(
      (password) => JSON.stringify(sessionStorage).includes(password),
      secret,
    ),
  ).toBe(false)
  await expect(page.locator('.accounttitle')).toContainText(email)
  await expect(page.locator('.accounttitle')).not.toContainText('Local profile')
  await expect(btn(page, 'Manage profiles')).toHaveCount(0)
  expect(calls[1].key).toBe(true)
  await btn(page, 'Settings').click()
  await expect(d).toContainText(email)
  await btn(d, 'Privacy & data').click()
  for (const kind of ['access', 'deletion']) {
    const [request] = await Promise.all([
      page.waitForEvent('download'),
      btn(d, 'Download ' + kind + ' request').click(),
    ])
    const text = await readFile(await request.path(), 'utf8')
    expect(text).toContain(email)
    expect(text).not.toContain(secret)
  }
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    btn(d, 'Download all saved data').click(),
  ])
  const contents = await readFile(await download.path(), 'utf8')
  expect(contents).not.toContain(secret)
  expect(contents).not.toContain('access_token')
  expect(JSON.parse(contents).profiles).toEqual([])
  await btn(d, 'Return to workspace').click()
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([
    'codetrace:email',
  ])
  await btn(page, 'Account').click()
  await btn(d, 'Sign out').click()
  await expect.poll(() => calls.at(-1).path).toBe('logout')
  await expect(d.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await expect(d.getByLabel('Email', { exact: true })).toHaveValue('')
  expect(await page.evaluate(() => localStorage.length)).toBe(0)
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0)
  await page.reload()
  await expect(page.locator('.accounttitle')).toContainText('Local profile')
})
test('Mobile email entry preserves leading zeros and requires all eight digits', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 })
  const { d, calls, agree } = await setup(page, true)
  await agree()
  await d.getByLabel('Password', { exact: true }).fill(randomUUID())
  await btn(d, 'Sign in').click()
  const fields = d.locator('fieldset input')
  await expect(fields).toHaveCount(8)
  const bounds = await fields.evaluateAll((nodes) =>
    nodes.map((x) => x.getBoundingClientRect().toJSON()),
  )
  expect(bounds[7].top).toBe(bounds[0].top)
  expect(bounds[7].right).toBeLessThanOrEqual(320)
  await fields.first().focus()
  await page.keyboard.type('012345')
  await btn(d, 'Continue').click()
  await expect(d.getByRole('alert')).toHaveText('Fill all 8 boxes.')
  await expect(fields.nth(6)).toBeFocused()
  expect(calls.some((x) => x.path === 'verify')).toBe(false)
  await page.keyboard.type('67')
  await btn(d, 'Continue').click()
  await expect(d.locator('legend')).toHaveText('Authenticator code')
  expect(calls.find((x) => x.path === 'verify').body.token).toBe('01234567')
  await expect(fields).toHaveCount(6)
  await expect(fields.first()).toHaveValue('')
})
test('Server rejects invalid code, resend waits, pasted code signs in without signup', async ({
  page,
}) => {
  const { control, d, calls, agree } = await setup(page)
  await agree()
  await d.getByLabel('Password', { exact: true }).fill(randomUUID())
  await btn(d, 'Sign in').click()
  await expect(d.getByRole('button', { name: /Resend code/ })).toBeDisabled()
  expect(calls[2].body.create_user).toBe(false)
  control.status = 403
  await paste(d)
  await page.keyboard.press('Enter')
  await expect(d.getByRole('alert')).toHaveText('Invalid code. Try again.')
  expect(await d.getByLabel('Digit 1').inputValue()).toBe('')
  control.status = 200
  const code = await paste(d)
  await page.keyboard.press('ArrowLeft')
  await expect(d.getByLabel('Digit 7')).toBeFocused()
  await btn(d, 'Continue').click()
  await secondFactor(d)
  await expect(d).toHaveCount(0)
  expect(calls.map((x) => x.path)).toEqual([
    'token',
    'logout',
    'otp',
    'verify',
    'verify',
    'user',
    'challenge',
    'mfa',
  ])
  expect(calls[4].body).toMatchObject({ token: code, type: 'email', email })
  await expect(btn(page, 'Account')).toBeVisible()
  await page.reload()
  await expect(btn(page, 'Account')).toBeVisible()
  await expect(page.locator('.accounttitle')).toContainText(email)
})
async function login(d, agree) {
  await agree()
  await d.getByLabel('Password', { exact: true }).fill(randomUUID())
  await btn(d, 'Sign in').click()
  await paste(d)
  await btn(d, 'Continue').click()
  await secondFactor(d)
  await expect(d).toHaveCount(0)
}
test('Reload uses fresh metadata and sign-out lets another account sign in', async ({
  page,
}) => {
  const { d, user, agree } = await setup(page)
  user.user_metadata = { display_name: 'River' }
  await login(d, agree)
  const title = page.locator('.accounttitle')
  await expect(title).toContainText('River')
  await expect(title).toContainText(email)
  user.user_metadata.display_name = 'Sky'
  await page.reload()
  await expect(title).toContainText('Sky')
  await btn(page, 'Account').click()
  await expect(d.getByRole('heading', { name: 'Sky' })).toBeVisible()
  await expect(d).not.toContainText('My workspace')
  await btn(d, 'Sign out').click()
  user.id = randomUUID()
  user.email = 'second@example.org'
  user.user_metadata = { display_name: 'Rain' }
  await d.getByLabel('Email', { exact: true }).fill(user.email)
  await login(d, agree)
  await expect(title).toContainText('Rain')
  await expect(title).toContainText(user.email)
  await expect(title).not.toContainText('Sky')
  await btn(page, 'Sign out').click()
  await expect(d.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await btn(d, 'Continue without an account').click()
  await expect(title).toContainText('My workspace')
  await expect(title).toContainText('Local profile')
  await expect(btn(page, 'Manage profiles')).toBeVisible()
})
test('Session expiry returns to the local profile and clears tab storage', async ({
  page,
}) => {
  await page.clock.install()
  const { d, agree } = await setup(page)
  await login(d, agree)
  await expect(page.locator('.accounttitle')).toContainText(email)
  await page.clock.fastForward(3601000)
  await expect(page.locator('.accounttitle')).toContainText('Local profile')
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0)
})
test('Offline sign-out cannot restore an account after reconnecting', async ({
  page,
  context,
}) => {
  const { d, agree } = await setup(page)
  await login(d, agree)
  await context.setOffline(true)
  await btn(page, 'Sign out').click()
  await expect(d.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await context.setOffline(false)
  await page.reload()
  await expect(page.locator('.accounttitle')).toContainText('Local profile')
})
test('A rejected session is cleared and cannot restore on another reload', async ({
  page,
}) => {
  const { d, agree, control, calls } = await setup(page)
  await login(d, agree)
  control.status = 401
  await page.reload()
  await expect(page.locator('.accounttitle')).toContainText('Local profile')
  expect(calls.at(-1).path).toBe('user')
  const count = calls.length
  await page.reload()
  await expect(btn(page, 'Sign in')).toBeVisible()
  expect(calls).toHaveLength(count)
})
test('Reloading between email and authenticator verification stays in guest mode', async ({
  page,
}) => {
  const { d, agree } = await setup(page)
  await agree()
  await d.getByLabel('Password', { exact: true }).fill(randomUUID())
  await btn(d, 'Sign in').click()
  await paste(d)
  await btn(d, 'Continue').click()
  await expect(d.locator('legend')).toHaveText('Authenticator code')
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0)
  await page.reload()
  await expect(page.locator('.accounttitle')).toContainText('Local profile')
})
test('Recovery requires a provider-issued recovery session before update', async ({
  page,
}) => {
  const { d, calls, agree } = await setup(page)
  await agree()
  await btn(d, 'Forgot your password?').click()
  await paste(d)
  await btn(d, 'Continue').click()
  await secondFactor(d)
  await d.getByLabel('New password').fill(randomUUID())
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0)
  await btn(d, 'Update password').click()
  await expect(d.getByRole('status')).toContainText('Password updated')
  expect(calls.map((x) => x.path)).toEqual([
    'recover',
    'verify',
    'user',
    'challenge',
    'mfa',
    'user',
    'logout',
  ])
  expect(calls[1].body.type).toBe('recovery')
})
test('Network changes disable form, guest dismisses without contacting Auth', async ({
  page,
  context,
}) => {
  const { d, calls } = await setup(page)
  await context.setOffline(true)
  await expect(btn(d, 'Sign in')).toBeDisabled()
  await expect(d).toContainText('offline')
  await btn(d, 'Continue without an account').click()
  await expect(page.locator('.start')).toBeVisible()
  expect(calls).toEqual([])
})

test('Successful request starts a real resend cooldown and a fresh request', async ({
  page,
}) => {
  await page.clock.install()
  const { calls, d, agree } = await setup(page)
  await agree()
  await d.getByLabel('Password', { exact: true }).fill(randomUUID())
  await btn(d, 'Sign in').click()
  const resend = d.getByRole('button', { name: /Resend code/ })
  await expect(resend).toBeDisabled()
  await page.clock.fastForward(61000)
  await expect(resend).toBeEnabled()
  await resend.click()
  await expect.poll(() => calls.length).toBe(4)
  expect(calls[3].body.create_user).toBe(false)
  await expect(resend).toBeDisabled()
  await btn(d, 'Back').click()
  await expect(btn(d, 'Sign in')).toBeDisabled()
})
test('Sign up sends a display name and requires confirmation before opening the account', async ({
  page,
}) => {
  await page.clock.install()
  const { d, calls, agree } = await setup(page)
  await btn(d, 'Sign up').click()
  const field = d.getByLabel('Password', { exact: true })
  const name = d.getByLabel('Display name')
  const secret = randomUUID()
  await field.fill(secret)
  await name.fill('   ')
  await btn(d, 'Sign up').click()
  await expect(name).toBeFocused()
  const alias = '<b>Sam</b>'
  await name.fill('  ' + alias + '  ')
  await agree()
  await btn(d, 'Sign up').click()
  await expect(d.getByRole('alert')).toContainText('permission')
  expect(calls).toEqual([])
  await d.getByLabel(/I am an adult/).check()
  await field.press('Enter')
  await expect(d.getByLabel('Digit 1')).toBeVisible()
  expect(calls.map((x) => x.path)).toEqual(['signup'])
  expect(calls[0].body).toMatchObject({
    email,
    password: secret,
    data: { display_name: alias },
  })
  const resend = d.getByRole('button', { name: /Resend code/ })
  await expect(resend).toBeDisabled()
  await page.clock.fastForward(61000)
  await resend.click()
  await expect.poll(() => calls.length).toBe(2)
  expect(calls[1].path).toBe('resend')
  expect(calls[1].body).toMatchObject({ email, type: 'signup' })
  const token = await paste(d)
  await btn(d, 'Continue').click()
  await secondFactor(d)
  await expect(d.getByText('Opening your workspace')).toBeVisible()
  await page.clock.fastForward(1000)
  await btn(page, 'Account').click()
  await expect(page.locator('.accounttitle')).toContainText(alias)
  await expect(d).toContainText(alias)
  await expect(d).toContainText(email)
  expect(calls[2].body).toMatchObject({ email, token, type: 'email' })
  expect(await page.evaluate(() => localStorage.length)).toBe(0)
})
test('A password is required even after switching modes and a rejected password sends no code', async ({
  page,
}) => {
  const { d, calls, agree, control } = await setup(page)
  const field = d.getByLabel('Password', { exact: true })
  await field.fill(randomUUID())
  await btn(d, 'Sign up').click()
  await expect(field).toHaveValue('')
  await btn(d, 'Sign in').click()
  await agree()
  await btn(d, 'Sign in').click()
  await expect(field).toBeFocused()
  expect(calls).toEqual([])
  control.status = 400
  await field.fill(randomUUID())
  await btn(d, 'Sign in').click()
  await expect(d.getByRole('alert')).toContainText(
    'Check your email and password',
  )
  expect(calls.map((x) => x.path)).toEqual(['token'])
})
test('An immediate signup session still needs an email code, and a different account is rejected', async ({
  page,
}) => {
  const { d, calls, agree, control } = await setup(page)
  control.autoConfirm = true
  await btn(d, 'Sign up').click()
  await d.getByLabel('Display name').fill('River')
  await d.getByLabel('Password', { exact: true }).fill(randomUUID())
  await agree()
  await d.getByLabel(/I am an adult/).check()
  await btn(d, 'Sign up').click()
  await expect(d.getByLabel('Digit 1')).toBeVisible()
  expect(calls.map((x) => x.path)).toEqual(['signup', 'logout', 'otp'])
  control.otherUser = true
  await paste(d)
  await btn(d, 'Continue').click()
  await expect(d.getByRole('alert')).toContainText('unavailable')
  expect(calls.map((x) => x.path)).toEqual([
    'signup',
    'logout',
    'otp',
    'verify',
    'logout',
  ])
  await btn(d, 'Continue without an account').click()
  await expect(btn(page, 'Sign in')).toBeVisible()
})
async function secondFactor(d) {
  await expect(d.locator('legend')).toHaveText('Authenticator code')
  await paste(d, 6)
  await btn(d, 'Continue').click()
}
test('A Supabase response below aal2 cannot open an account', async ({
  page,
}) => {
  const { control, d, agree } = await setup(page)
  await agree()
  await d.getByLabel('Password', { exact: true }).fill(randomUUID())
  await btn(d, 'Sign in').click()
  await d.getByLabel('Digit 1').waitFor()
  await paste(d)
  await btn(d, 'Continue').click()
  control.low = true
  await secondFactor(d)
  await expect(d.getByRole('alert')).toContainText('unavailable')
  await expect(d.getByText('Opening your workspace')).toHaveCount(0)
  await btn(d, 'Continue without an account').click()
  await expect(btn(page, 'Sign in')).toBeVisible()
})
test('Motion responds to reduced motion and preserves editor undo', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto(url)
  await btn(page.locator('nav'), 'Code review').click()
  await btn(page, 'Load example').click()
  const editor = page.locator('.cm-content'),
    before = await editor.innerText()
  const indicator = () =>
    page
      .locator('.findings .tabs')
      .evaluate((el) => getComputedStyle(el, '::before').translate)
  await btn(page, 'Error list').click()
  await expect.poll(indicator).toContain('100%')
  await btn(page, 'Plain English').click()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect.poll(indicator).toBe('none')
  await page.getByRole('button', { name: /^Fix syntax/ }).click()
  await btn(page, 'Undo').click()
  expect(await editor.innerText()).toBe(before)
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
})
