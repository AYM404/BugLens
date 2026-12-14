import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

async function open(page, lang, code, standalone = false) {
  await page.goto(
    standalone ? pathToFileURL(resolve('CodeTrace.html')).href : '/',
  )
  await page.locator('nav').getByText('Code review').click()
  await page.locator('.review input[type=file]').setInputFiles({
    name: 'Example.' + lang,
    mimeType: 'text/plain',
    buffer: Buffer.from(code),
  })
  await expect(page.locator('.cm-content')).toContainText(code.split('\n')[0])
}
const run = (page) =>
  page.getByRole('button', { name: 'Run', exact: true }).click()
const status = (page) => page.locator('.runstatus')
const output = (page) => page.locator('.runlog')

for (const [lang, code, phase, expected] of [
  [
    'cpp',
    '#include <iostream>\nint main(){ int a[]={2,4}; int i; std::cin>>i; std::cout<<a[i]; }',
    'Runtime error',
    /index 5 out of bounds.*main.cpp:2/,
  ],
  [
    'c',
    '#include <stdio.h>\nint main(){ int n; scanf("%d",&n); printf("%d",20/(n-5)); }',
    'Runtime error',
    /Division by zero.*main.c:2/,
  ],
  [
    'java',
    'public class Example { public static void main(String[] args){ int[] a={7}; System.out.println(a[3]); }}',
    'Runtime error',
    /ArrayIndexOutOfBoundsException/,
  ],
  [
    'py',
    'print("before")\na=[1]\nprint(a[int(input())])',
    'Runtime error',
    /before[\s\S]*IndexError/,
  ],
  [
    'js',
    'console.log(readline())\nthrow new RangeError("too far")',
    'Runtime error',
    /5[\s\S]*RangeError: too far/,
  ],
  ['ts', 'const n: number = "hello";', 'Compilation error', /TS2322/],
  [
    'ts',
    'const n: number = Number(stdin); console.log(n * 2)',
    'Finished',
    /10/,
  ],
  [
    'sql',
    'CREATE TABLE s(n); INSERT INTO s VALUES(5); SELECT n+3 AS result FROM s;',
    'Finished',
    /result\s+8/,
  ],
  ['sql', 'SELECT * FROM missing;', 'SQL error', /no such table/],
]) {
  test(lang + ' ' + phase + ' ' + expected.source, async ({ page }) => {
    test.setTimeout(75000)
    const requests = []
    page.on('request', (req) => {
      if (
        /^https?:/.test(req.url()) &&
        !req.url().startsWith('http://127.0.0.1:3000/')
      )
        requests.push(req.url())
    })
    await open(page, lang, code)
    if (lang !== 'sql') await page.getByLabel('Standard input').fill('5')
    await run(page)
    await expect(status(page)).toHaveText(phase, { timeout: 50000 })
    await expect(output(page)).toContainText(expected)
    if (lang === 'py' || lang === 'cpp' || lang === 'c') {
      await page.getByText(/^Go to line/).click()
      await expect(page.locator('.cm-content')).toBeFocused()
    }
    expect(requests).toEqual([])
  })
}
test('fix a missing stream operator, run offline, then clear stale output', async ({
  page,
}) => {
  test.setTimeout(75000)
  await open(
    page,
    'cpp',
    '#include <iostream>\nint main(){ std::cout  "Hi"; }',
    true,
  )
  await page.getByText('Apply fix', { exact: true }).click()
  await expect(page.locator('.cm-content')).toContainText('std::cout << "Hi";')
  await run(page)
  await expect(status(page)).toHaveText('Finished', { timeout: 50000 })
  await expect(output(page)).toContainText('Hi')
  await page.getByLabel('Standard input').fill('123')
  await expect(status(page)).toHaveText('Ready')
})
test('Stop a loop without blocking the editor', async ({ page }) => {
  await open(page, 'js', 'while(true){}')
  await run(page)
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await expect(status(page)).toHaveText('Stopped')
  await expect(page.locator('iframe')).toHaveCount(0)
  await run(page)
  await expect(status(page)).toHaveText('Time limit reached', { timeout: 8000 })
  await expect(page.locator('iframe')).toHaveCount(0)
})
