import { assets, assetBytes, runtimePlugin } from './runtime-assets.js'
import { defineConfig, loadEnv } from 'vite'
import { publicConfig } from './auth-config.js'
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
  server.middlewares.use('/runtime', (req, res) => {
    const file = req.url.slice(1)
    if (!assets.has(file)) {
      res.statusCode = 404
      return res.end()
    }
    res.setHeader('Content-Type', 'application/octet-stream')
    res.end(assetBytes(file))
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
export default defineConfig(({ mode }) => ({
  base: './',
  define: {
    'import.meta.env.BUGLENS_AUTH': JSON.stringify(
      publicConfig(loadEnv(mode, process.cwd(), 'VITE_SUPABASE_')),
    ),
  },
  plugins: [
    runtimePlugin(),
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
}))
