import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { zipSync } from 'fflate'
function archive(req, res) {
  const files = [
    'README.md',
    'example.csv',
    'package.json',
    'package-lock.json',
    'vite.config.js',
    'index.html',
    ...['src', 'tests'].flatMap((dir) =>
      readdirSync(dir)
        .filter((f) => /\.(css|jsx|js)$/.test(f))
        .map((f) => dir + '/' + f),
    ),
  ]
  const entries = Object.fromEntries(files.map((f) => [f, readFileSync(f)]))
  if (existsSync('dist/index.html'))
    entries['CodeTrace.html'] = readFileSync('dist/index.html')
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
let contests,
  expires = 0
async function request(method) {
  const res = await fetch('https://codeforces.com/api/' + method, {
    signal: AbortSignal.timeout(16000),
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
  server.middlewares.use('/api/history', async (req, res) => {
    const handle = new URL(req.url, 'http://localhost').searchParams.get(
      'handle',
    )
    res.setHeader('Content-Type', 'application/json')
    try {
      if (!handle || !/^[a-zA-Z0-9_.-]{1,32}$/.test(handle))
        throw Error('Check the Codeforces handle.')
      const status = await request(
        'user.status?handle=' + handle + '&from=1&count=500',
      )
      if (Date.now() > expires) {
        await new Promise((done) => setTimeout(done, 2100))
        contests = await request('contest.list?gym=false')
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
  server: {
    allowedHosts: [
      '1b3f89410910819183ab1177e0c52144--3000--preview.chatgpt.site',
    ],
  },
  preview: {
    allowedHosts: [
      '1b3f89410910819183ab1177e0c52144--3000--preview.chatgpt.site',
    ],
  },
})
