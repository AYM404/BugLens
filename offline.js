import { zipSync } from 'fflate'
import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { assets } from './runtime-assets.js'

// Keep the hosted page light. Only the optional file:// build embeds all engines.
const html = readFileSync('dist/index.html', 'utf8')
const data = Array.from(assets.keys(), (file) => {
  const bytes = gzipSync(readFileSync('dist/runtime/' + file))
  return (
    '<script type="application/octet-stream" id="asset-' +
    file +
    '">' +
    bytes.toString('base64') +
    '</script>'
  )
})
const notices = readFileSync('dist/runtime/notices.txt', 'utf8')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
data.push('<pre hidden id="third-party-notices">' + notices + '</pre>')
writeFileSync(
  'CodeTrace.html',
  html.replace('</body>', () => data.join('\n') + '</body>'),
)

writeFileSync(
  'dist/CodeTrace-offline.zip',
  zipSync(
    {
      'CodeTrace.html': readFileSync('CodeTrace.html'),
      LICENSE: readFileSync('LICENSE'),
      'notices.txt': readFileSync('dist/runtime/notices.txt'),
    },
    { level: 3 },
  ),
)
