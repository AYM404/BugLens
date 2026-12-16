import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

for (const [ext, source] of [
  ['cpp', '#include <iostream>\nint main(){int n;std::cin>>n;std::cout<<n*3;}'],
  [
    'c',
    '#include <stdio.h>\nint main(){int n;scanf("%d",&n);printf("%d",n*3);return 0;}',
  ],
  [
    'java',
    'import java.util.Scanner;\npublic class Main{public static void main(String[] args){int n=new Scanner(System.in).nextInt();System.out.println(n*3);}}',
  ],
])
  test('Reuse compiled ' + ext + ' only until an edit', async ({ page }) => {
    test.setTimeout(75000)
    await page.goto(pathToFileURL(resolve('BugLens.html')).href)
    await page.locator('nav').getByText('Code review').click()
    await page
      .locator('.review input[type=file]')
      .setInputFiles({
        name: 'Main.' + ext,
        mimeType: 'text/plain',
        buffer: Buffer.from(source),
      })
    const run = async (input, output) => {
      await page.getByLabel('Standard input').fill(input)
      await page.getByLabel('Run code').click()
      await expect(page.locator('.runstatus')).toHaveText('Finished', {
        timeout: 30000,
      })
      await expect(page.locator('.runlog pre')).toHaveText(output)
    }
    await run('14', '42')
    await expect(page.locator('.runpanel')).toHaveAttribute(
      'data-compiled',
      'true',
    )
    await run('7', '21')
    await page.locator('.cm-content').fill(source.replace('n*3', 'n*4'))
    await expect(page.locator('.runpanel')).not.toHaveAttribute(
      'data-compiled',
      'true',
    )
    await run('7', '28')
  })
