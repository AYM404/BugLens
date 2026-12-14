import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { zipSync } from 'fflate'
function archive(req, res) {
  const files = [
    'README.md',
    'playwright.config.js',
    'ASSUMPTIONS.md',
    'DEMO_SCRIPT.md',
    'docs/overview.png',
    'LICENSE',
    '.github/workflows/check.yml',
    '.prettierrc.json',
    'eslint.config.js',
    '.gitignore',
    'example.csv',
    'package.json',
    'package-lock.json',
    'vite.config.js',
    'index.html',
    ...['src', 'tests', 'e2e'].flatMap((dir) =>
      readdirSync(dir)
        .filter((f) => /\.(css|jsx|js)$/.test(f))
        .map((f) => dir + '/' + f),
    ),
  ]
  const entries = Object.fromEntries(files.map((f) => [f, readFileSync(f)]))
  entries['CodeTrace.html'] = readFileSync(
    existsSync('dist/index.html') ? 'dist/index.html' : 'CodeTrace.html',
  )
  for (const pkg of [
    '@fontsource-variable/inter',
    '@fontsource-variable/space-grotesk',
    'react',
    'react-dom',
    'lucide-react',
    'papaparse',
    'fflate',
    ...Object.keys(
      JSON.parse(readFileSync('package-lock.json', 'utf8')).packages,
    )
      .filter((k) =>
        /^node_modules\/(@codemirror|@lezer|@marijn|crelt|style-mod|w3c-keyname|bidi-js|@types\/trusted-types)/.test(
          k,
        ),
      )
      .map((k) => k.slice('node_modules/'.length)),
  ]) {
    const license = ['LICENSE', 'LICENSE.txt', 'LICENSE.md'].find((file) =>
      existsSync('node_modules/' + pkg + '/' + file),
    )
    if (license)
      entries['licenses/' + pkg.replace('/', '-') + '.txt'] = readFileSync(
        'node_modules/' + pkg + '/' + license,
      )
  }
  res.setHeader('Content-Type', 'application/zip')
  res.setHeader('Content-Disposition', 'attachment; filename="CodeTrace.zip"')
  res.end(zipSync(entries))
}
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { pace, statusMethod } from './src/codeforces.js'
const schedule = pace()
let contests,
  expires = 0
const request = (method, signal) =>
  schedule(() => readPublic(method, signal), signal)
async function readPublic(method, signal) {
  const res = await fetch('https://codeforces.com/api/' + method, {
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(16000)])
      : AbortSignal.timeout(16000),
  })
  if (!res.ok)
    throw Error(
      'Codeforces returned ' + res.status + '. Try later or import a file.',
    )
  const data = await res.json()
  if (data.status !== 'OK')
    throw Error('Codeforces could not find that account. Check the handle.')
  return data.result
}
function setup(server) {
  server.middlewares.use('/CodeTrace.zip', archive)
  server.middlewares.use('/runtime', (req, res) => {
    const file = req.url.slice(1)
    if (
      ![
        'pyodide.js',
        'pyodide.asm.js',
        'pyodide.asm.wasm',
        'python_stdlib.zip',
        'pyodide-lock.json',
      ].includes(file)
    ) {
      res.statusCode = 404
      return res.end()
    }
    res.setHeader('Content-Type', 'application/octet-stream')
    res.end(readFileSync('node_modules/pyodide/' + file))
  })
  server.middlewares.use('/api/problems', async (req, res) => {
    res.setHeader('Content-Type', 'application/json')
    try {
      const { problems } = await request('problemset.problems')
      res.end(
        JSON.stringify(
          problems
            .filter((p) => p.rating && p.contestId)
            .map(({ contestId, index, rating, name, tags }) => ({
              contestId,
              index,
              rating,
              name,
              tags,
            })),
        ),
      )
    } catch {
      res.statusCode = 503
      res.end('[]')
    }
  })
  server.middlewares.use('/api/rating', async (req, res) => {
    res.setHeader('Content-Type', 'application/json')
    const handle = new URL(req.url, 'http://localhost').searchParams.get(
      'handle',
    )
    if (!handle || !/^[a-zA-Z0-9_.-]{1,32}$/.test(handle)) {
      res.statusCode = 400
      return res.end('[]')
    }
    try {
      res.end(JSON.stringify(await request('user.rating?handle=' + handle)))
    } catch {
      res.end('[]')
    }
  })
  server.middlewares.use('/api/history', async (req, res) => {
    const handle = new URL(req.url, 'http://localhost').searchParams.get(
      'handle',
    )
    res.setHeader('Content-Type', 'application/json')
    try {
      if (!handle || !/^[a-zA-Z0-9_.-]{1,32}$/.test(handle))
        throw Error('Check the Codeforces handle.')
      const from = Number(
        new URL(req.url, 'http://localhost').searchParams.get('from') ?? 1,
      )
      const controller = new AbortController()
      res.on('close', () => controller.abort())
      const status = await request(
        statusMethod(handle, from),
        controller.signal,
      )
      if (Date.now() > expires) {
        contests = await request('contest.list?gym=false', controller.signal)
        expires = Date.now() + 900000
      }
      const ids = new Set(status.map((s) => s.contestId))
      res.end(
        JSON.stringify({
          status,
          contests: contests.filter((c) => ids.has(c.id)),
        }),
      )
    } catch (err) {
      res.statusCode = 400
      res.end(JSON.stringify({ error: err.message }))
    }
  })
}
export default defineConfig({
  plugins: [
    react(),
    viteSingleFile(),
    {
      name: 'codeforces',
      configureServer: setup,
      configurePreviewServer: setup,
    },
  ],
  server: { host: 'localhost' },
  preview: { host: 'localhost' },
})
