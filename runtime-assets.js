import { readFileSync, readdirSync } from 'node:fs'
import { build } from 'vite'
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
  // Both pinned packages combine compile and run. Capture the emitted module
  // at the boundary, before execution. Never reuse a program's memory or I/O.
  if (file === 'worker-java.js' || file === 'clang-wasm.global.js') {
    const java = file === 'worker-java.js'
    const source = bytes.toString()
    const marker = java
      ? 'async function mt(t,e,r="posix"){'
      : 'async function kr(n,{args:e,input:t}){'
    if (!source.includes(marker))
      throw Error('Check compiler adapter for ' + file)
    const patched = source.replace(
      marker,
      java
        ? '/* BugLens modification: use selected Java filename and retain compiled module. */ self.runBinary=mt;' +
            marker +
            'self.retainBinary(t);'
        : '/* BugLens modification: retain compiled module. */ self.runBinary=kr;' +
            marker +
            'self.retainBinary(n.bytes,n.fileName);',
    )
    if (!java) return Buffer.from(patched)
    const fixed = patched.replace(
      'addSourceFile("Main.java",',
      'addSourceFile(self.sourceFile,',
    )
    if (!fixed.includes('addSourceFile(self.sourceFile,'))
      throw Error('Check Java worker API')
    return Buffer.from(fixed)
  }
  return bytes
}
export function runtimePlugin() {
  return {
    name: 'buglens-runtime',
    async generateBundle() {
      // A separate ESM asset keeps the SDK out of guest startup, even in a single file.
      const [sdk] = await build({
        configFile: false,
        logLevel: 'error',
        build: {
          lib: { entry: 'src/supabase-client.js', formats: ['es'] },
          write: false,
          minify: 'oxc',
        },
      })
      const chunk = sdk.output[0]
      if (chunk.imports.length || chunk.dynamicImports.length)
        throw Error('Auth must be self-contained')
      this.emitFile({
        type: 'asset',
        fileName: 'runtime/supabase.js',
        source: chunk.code,
      })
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
