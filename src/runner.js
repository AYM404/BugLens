import { javaNames } from './diagnostics.js'
import { gunzipSync } from 'fflate'
import { runtimes, fileName } from './runtimes.js'

export async function loadAsset(file, signal) {
  const embedded = document.getElementById('asset-' + file)
  if (embedded) {
    if (Uint8Array.fromBase64 && globalThis.DecompressionStream) {
      const bytes = Uint8Array.fromBase64(embedded.textContent)
      return new Response(
        new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')),
      ).arrayBuffer()
    }
    const raw = atob(embedded.textContent)
    const compressed = new Uint8Array(raw.length)
    for (let i = 0; i < raw.length; i++) compressed[i] = raw.charCodeAt(i)
    return gunzipSync(compressed).buffer
  }
  const res = await fetch(new URL('runtime/' + file, location.href), {
    signal,
    redirect: 'error',
  })
  if (!res.ok || res.headers.get('content-type')?.includes('text/html'))
    throw Error(
      'Missing runtime file: ' +
        file +
        '. Rebuild BugLens with npm run build.',
    )
  return res.arrayBuffer()
}
export async function loadAssets(files, signal) {
  return Object.fromEntries(
    await Promise.all(
      files.map(async (path) => {
        const file = fileName(path)
        return [file, await loadAsset(file, signal)]
      }),
    ),
  )
}

// Only the bridge runs in the frame. Library bytes are separate from the
// submitted program, which is passed as data to a disposable worker.
const bridge = `<script>
onmessage=({data:{assets,scripts,lang,replay},ports:[port]})=>{
  const parts=scripts.flatMap(name=>[assets[name],'\\n;\\n'])
  const worker=new Worker(URL.createObjectURL(new Blob(parts,{type:'text/javascript'})))
  worker.onerror=e=>port.postMessage({error:e.message||'Worker failed to start.'})
  worker.onmessage=({data:msg})=>{
    if(msg?.type==='initialized'){
      port.onmessage=({data})=>data?worker.postMessage(data):worker.terminate()
    }else if(msg?.type==='init-error')port.postMessage({error:msg.error})
    else if(msg?.type==='result'||msg?.type==='compiled')port.postMessage(msg)
  }
  worker.postMessage({assets,lang,replay},Object.values(assets))
}
</script>`
function prepare(lang, replay = false) {
  const control = new AbortController()
  const files = runtimes[lang].filter(
    (f) => !replay || f.endsWith('.js') || f.endsWith('deobfuscator.wasm'),
  )
  const scripts = files
    .map(fileName)
    .filter((f) => f.endsWith('.js'))
    .concat('execute.js')
  const frame = document.createElement('iframe')
  const { port1: port, port2 } = new MessageChannel()
  frame.hidden = true
  frame.sandbox = 'allow-scripts'
  const policy = document.createElement('meta')
  policy.httpEquiv = 'Content-Security-Policy'
  policy.content =
    "default-src 'none'; script-src 'unsafe-inline' blob: " +
    (lang === 'java' ? "'unsafe-eval'" : "'wasm-unsafe-eval'") +
    "; worker-src blob:; connect-src 'none'"
  frame.srcdoc = policy.outerHTML + bridge
  loadAssets([...files, 'execute.js'], control.signal)
    .then((assets) => {
      if (control.signal.aborted) return
      frame.onload = () =>
        frame.contentWindow?.postMessage(
          { scripts, assets, lang, replay },
          '*',
          [port2, ...Object.values(assets)],
        )
      document.body.append(frame)
    })
    .catch((e) => {
      if (!control.signal.aborted) port2.postMessage({ error: e.message })
    })
  return {
    lang,
    port,
    close() {
      control.abort()
      port.postMessage(null)
      port.close()
      frame.remove()
    },
  }
}

// Only the next run is prepared. A used frame is never shared between programs.
let idle
export function warm(lang) {
  if (!['c', 'cpp', 'java', 'py'].includes(lang)) return
  idle?.close()
  const prepared = (idle = prepare(lang))
  return () => {
    if (idle === prepared) {
      idle.close()
      idle = null
    }
  }
}

export async function execute(
  { lang, text },
  input,
  signal,
  progress,
  binary,
  retain,
) {
  signal.throwIfAborted()
  const names = lang === 'java' ? javaNames(text) : {}
  if (names.error) return { status: 'Compilation error', stderr: names.error }
  const runtime = binary
    ? prepare(lang, true)
    : idle?.lang === lang
      ? idle
      : prepare(lang)
  if (runtime === idle) idle = null
  const { port } = runtime
  progress(
    !binary && ['c', 'cpp', 'java', 'ts'].includes(lang)
      ? 'Compiling and running…'
      : 'Running…',
  )
  try {
    return await new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), {
        once: true,
      })
      port.onmessage = ({ data }) => {
        if (data.type === 'compiled') {
          if (
            !binary &&
            ['java', 'c', 'cpp'].includes(lang) &&
            data.bytes instanceof Uint8Array &&
            data.bytes.byteLength <= 8388608
          )
            retain({ bytes: data.bytes, fileName: data.fileName })
          return
        }
        if (data.type !== 'result')
          return reject(Error(String(data.error).slice(0, 500)))
        const stdout = String(data.stdout ?? '').slice(0, 32768)
        let stderr = String(data.stderr || data.error || '').slice(0, 32768)
        const exitCode = Number(data.exitCode)
        let status = data.status
        if (lang === 'java')
          status =
            data.runMs == null
              ? 'Compilation error'
              : !data.ok ||
                  /Exception in thread|^java\.\w+\.\w+(?:Exception|Error)\b/m.test(
                    stderr,
                  )
                ? 'Runtime error'
                : 'Finished'
        if (lang === 'java' && status === 'Runtime error') {
          if (/array element access out of bounds/i.test(stderr))
            stderr = 'ArrayIndexOutOfBoundsException: ' + stderr
          else if (/divide by zero|division by zero/i.test(stderr))
            stderr = 'ArithmeticException: ' + stderr
          else if (
            /null (?:reference|dereference)|dereferencing a null/i.test(stderr)
          )
            stderr = 'NullPointerException: ' + stderr
        }
        resolve({ stdout, stderr, status: String(status), exitCode })
      }
      port.postMessage({ source: text, input, ...names, binary })
    })
  } finally {
    runtime.close()
  }
}
