import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
test.beforeEach(async ({ page }) => {
  await page.goto(pathToFileURL(resolve('BugLens.html')).href)
  await page.locator('nav').getByText('Code review').click()
})
test('paste offers one switch, preserves undo and allows refusal', async ({
  page,
}) => {
  const editor = page.locator('.cm-content')
  async function paste(text) {
    await editor.focus()
    await editor.press('Control+a')
    await editor.evaluate((el, text) => {
      const data = new DataTransfer()
      data.setData('text/plain', text)
      el.dispatchEvent(
        new ClipboardEvent('paste', {
          clipboardData: data,
          bubbles: true,
          cancelable: true,
        }),
      )
    }, text)
  }
  await paste('print(42)')
  await page.getByText('Keep C++').click()
  await editor.press('End')
  await editor.press('Space')
  await expect(page.locator('.paste-offer')).toHaveCount(0)
  await paste('n = int(input())')
  await page.getByText('Switch to Python').click()
  await expect(page.getByLabel('Language', { exact: true })).toContainText(
    'Python',
  )
  await page.getByLabel('Undo', { exact: true }).click()
  await expect(editor).toContainText('print(42)')
  await page.getByLabel('Redo', { exact: true }).click()
  await expect(editor).toContainText('n = int(input())')
  await paste('a + b')
  await expect(page.locator('.paste-offer')).toHaveCount(0)
})
test('Java uses the main method, with filename correction and download', async ({
  page,
}) => {
  await page.locator('.review input[type=file]').setInputFiles({
    name: 'Wrong.java',
    mimeType: 'text/plain',
    buffer: Buffer.from(
      'public class Helper {} class Solution {public static void main(String[] args){System.out.println(42);}}',
    ),
  })
  await page.getByText('Rename to Helper.java').click()
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByLabel('Download code', { exact: true }).click(),
  ])
  expect(file.suggestedFilename()).toBe('Helper.java')
  await page.getByLabel('Run code').click()
  await expect(page.locator('.runstatus')).toHaveText('Finished', {
    timeout: 25000,
  })
  await expect(page.locator('.runlog')).toContainText('42')
})
test('Console and code render user markup as text with no network', async ({
  page,
}) => {
  const external = []
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) external.push(r.url())
  })
  const text = '<b>plain text</b><img alt="example">'
  await page.locator('.review input[type=file]').setInputFiles({
    name: 'text.js',
    mimeType: 'text/plain',
    buffer: Buffer.from('console.log(stdin)'),
  })
  await page.getByLabel('Standard input').fill(text)
  await page.getByLabel('Run code').click()
  await expect(page.locator('.runlog pre')).toHaveText(text)
  await expect(page.locator('.runlog img, .runlog b')).toHaveCount(0)
  await expect(page.locator('.transcript textarea')).toHaveValue(text)
  expect(external).toEqual([])
})

for (const language of ['js', 'ts']) {
  test(
    'Line input preserves blank lines and ends cleanly in ' + language,
    async ({ page }) => {
      await page.locator('.review input[type=file]').setInputFiles({
        name: 'lines.' + language,
        mimeType: 'text/plain',
        buffer: Buffer.from(
          'console.log(JSON.stringify([readline(), readline(), readline(), readline()]))',
        ),
      })
      for (const [text, want] of [
        ['a\n\nb\n', '["a","","b",null]'],
        ['', '[null,null,null,null]'],
        ['1\n2', '["1","2",null,null]'],
      ]) {
        await page.getByLabel('Standard input').fill(text)
        await page.getByLabel('Run code').click()
        await expect(page.locator('.runlog pre')).toHaveText(want)
      }
    },
  )
}
test('Output is bounded and consecutive scripts get fresh state', async ({
  page,
}) => {
  await page.locator('.review input[type=file]').setInputFiles({
    name: 'bounded.js',
    mimeType: 'text/plain',
    buffer: Buffer.from(
      "console.log(globalThis.previous || 'fresh'); globalThis.previous = 'used';console.log('x'.repeat(40000))",
    ),
  })
  for (let i = 0; i < 2; i++) {
    await page.getByLabel('Run code').click()
    await expect(page.locator('.runstatus')).toHaveText('Finished')
    const content = await page.locator('.runlog pre').textContent()
    expect(content).toMatch(/^fresh\nx+\n\[Output truncated\]$/)
    expect(content.length).toBeLessThanOrEqual(32768)
    await expect(page.locator('iframe')).toHaveCount(0)
  }
})
