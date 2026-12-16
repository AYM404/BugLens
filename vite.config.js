import { assets, assetBytes, runtimePlugin } from './runtime-assets.js'
import { defineConfig, loadEnv } from 'vite'
import { publicConfig } from './auth-config.js'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { handleApi } from './api.js'
import { pace } from './src/codeforces.js'
import { projectUrl } from './src/deployment.js'
const schedule = pace()
const base = process.env.BUGLENS_BASE_PATH || '/'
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
  server.middlewares.use('/api', async (req, res, next) => {
    try {
      const controller = new AbortController()
      res.on('close', () => controller.abort())
      const response = await handleApi(
        new Request('http://localhost/api' + req.url, {
          method: req.method,
          signal: controller.signal,
        }),
        fetch,
        schedule,
      )
      res.writeHead(response.status, Object.fromEntries(response.headers))
      res.end(Buffer.from(await response.arrayBuffer()))
    } catch (error) {
      next(error)
    }
  })
}
export default defineConfig(({ mode }) => {
  const config = publicConfig(loadEnv(mode, process.cwd(), 'VITE_SUPABASE_'))
  return {
    base,
    define: { 'import.meta.env.BUGLENS_AUTH': JSON.stringify(config) },
    plugins: [
      // Share only the already public browser configuration with the other build.
      {
        name: 'pages-public-config',
        generateBundle() {
          if (
            base === '/BugLens/' &&
            config?.url === projectUrl &&
            config.key.startsWith('sb_publishable_')
          )
            this.emitFile({
              type: 'asset',
              fileName: 'public-config.json',
              source: JSON.stringify(config),
            })
        },
      },
      runtimePlugin(),
      react(),
      viteSingleFile({ overrideConfig: { base } }),
      {
        name: 'codeforces',
        configureServer: setup,
        configurePreviewServer: setup,
      },
    ],
    server: { host: 'localhost' },
    preview: { host: 'localhost' },
  }
})
