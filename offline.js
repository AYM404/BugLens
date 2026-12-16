import { zipSync } from 'fflate'
import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { loadEnv } from 'vite'
import { publicConfig } from './auth-config.js'
import { assets } from './runtime-assets.js'

export function standalone(dist, config) {
  const connections = config ? config.url + '/auth/v1/' : "'none'"
  const html = readFileSync(dist + '/index.html', 'utf8')
    .replace(/\sdata-(?:sdk|auth)="[^"]+"/g, '')
    .replace(
      '<head>',
      `<head><meta http-equiv="Content-Security-Policy" content="connect-src ${connections}; img-src data: blob:; font-src data:; media-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:; style-src 'unsafe-inline'">`,
    )
  const data = Array.from([...assets.keys(), 'supabase.js'], (file) => {
    const bytes = gzipSync(readFileSync(dist + '/runtime/' + file))
    return (
      '<script type="application/octet-stream" id="asset-' +
      file +
      '">' +
      bytes.toString('base64') +
      '</script>'
    )
  })
  const notices = readFileSync(dist + '/runtime/notices.txt', 'utf8')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
  data.push('<pre hidden id="third-party-notices">' + notices + '</pre>')
  return html.replace('</body>', () => data.join('\n') + '</body>')
}
if (import.meta.main) {
  const config = publicConfig(
    loadEnv('production', process.cwd(), 'VITE_SUPABASE_'),
  )
  writeFileSync('BugLens.html', standalone('dist', config))
  writeFileSync(
    'dist/BugLens-offline.zip',
    zipSync(
      {
        'BugLens.html': readFileSync('BugLens.html'),
        LICENSE: readFileSync('LICENSE'),
        'notices.txt': readFileSync('dist/runtime/notices.txt'),
      },
      { level: 3 },
    ),
  )
}
