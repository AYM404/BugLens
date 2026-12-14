import { readFileSync, readdirSync } from 'node:fs'
import { runtimes, fileName } from './src/runtimes.js'

export const assets = new Map([['execute.js', 'execute.js']])
for (const path of Object.values(runtimes).flat())
  assets.set(fileName(path), 'node_modules/' + path)
export function assetBytes(file) {
  if (file === 'ts-libs.json') {
    const dir = 'node_modules/typescript/lib/'
    const libs = readdirSync(dir).filter((name) =>
      /^lib\.(es.*|decorators.*|webworker.*)\.d\.ts$/.test(name),
    )
    return Buffer.from(
      JSON.stringify(
        Object.fromEntries(
          libs.map((name) => [name, readFileSync(dir + name, 'utf8')]),
        ),
      ),
    )
  }
  const bytes = readFileSync(assets.get(file))
  if (file === 'worker-java.js') {
    // The packaged worker hardcodes Main.java, independently of mainClass.
    const fixed = bytes
      .toString()
      .replace('addSourceFile("Main.java",', 'addSourceFile(self.sourceFile,')
    if (!fixed.includes('addSourceFile(self.sourceFile,'))
      throw Error('Check Java worker API')
    return Buffer.from(fixed)
  }
  return bytes
}
export function runtimePlugin() {
  return {
    name: 'codetrace-runtime',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'runtime/notices.txt',
        source: readdirSync('licenses')
          .map((file) => file + '\n' + readFileSync('licenses/' + file, 'utf8'))
          .join('\n\n'),
      })
      for (const [file] of assets)
        this.emitFile({
          type: 'asset',
          fileName: 'runtime/' + file,
          source: assetBytes(file),
        })
    },
  }
}
