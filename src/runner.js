import { parser as java } from '@lezer/java'
import { gunzipSync } from 'fflate'
import { runtimes, fileName } from './runtimes.js'

async function loadAsset(file, signal) {
  const embedded = document.getElementById('asset-' + file)
  if (embedded) {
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
        '. Rebuild CodeTrace with npm run build.',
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
onmessage=({data,ports:[port]})=>{
  const {assets,scripts,lang,source,input,mainClass}=data
  const parts=scripts.flatMap(name=>[assets[name],'\\n;\\n'])
  const url=URL.createObjectURL(new Blob(parts,{type:'text/javascript'}))
  const worker=new Worker(url)
  port.onmessage=()=>worker.terminate()
  worker.onerror=e=>port.postMessage({error:e.message||'Worker failed to start.'})
  worker.onmessage=({data:msg})=>{
    if(msg?.type==='initialized'){
      worker.postMessage({cmd:'run',source,input,mainClass})
    }else if(msg?.type==='init-error')port.postMessage({error:msg.error})
    else if(msg?.type==='result')port.postMessage(msg)
  }
  worker.postMessage({assets,lang,source,input,mainClass})
}
</script>`

function javaEntry(text) {
  const classes = java.parse(text).topNode.getChildren('ClassDeclaration')
  const entry =
    classes.find((node) => node.getChild('Modifiers')?.getChild('public')) ||
    classes.find((node) =>
      /\bstatic\s+void\s+main\s*\(/.test(text.slice(node.from, node.to)),
    ) ||
    classes[0]
  const name = entry?.getChild('Definition')
  return name ? text.slice(name.from, name.to) : 'Main'
}
export async function execute({ lang, text }, input, signal, progress) {
  const files = runtimes[lang]
  const assets = await loadAssets([...files, 'execute.js'], signal)
  signal.throwIfAborted()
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
  const mainClass = lang === 'java' ? javaEntry(text) : undefined
  progress(
    ['c', 'cpp', 'java', 'ts'].includes(lang)
      ? 'Compiling and running…'
      : 'Running…',
  )
  try {
    return await new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), {
        once: true,
      })
      port.onmessage = ({ data }) => {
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
      frame.onload = () =>
        frame.contentWindow.postMessage(
          { scripts, assets, source: text, input, lang, mainClass },
          '*',
          [port2, ...Object.values(assets)],
        )
      document.body.append(frame)
    })
  } finally {
    port.postMessage(null)
    port.close()
    frame.remove()
  }
}
