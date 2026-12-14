import React, { useState, useEffect, useRef } from 'react'
import workerText from './python-worker.js'
import { exampleInput, findMismatch } from './counter'
// Only trusted runtime bytes and a fixed bridge enter this frame. Programs travel as data.
const bridge = `
<script>
onmessage=({ports:[port],data})=>{
 const workers=data.programs.map(code=>{
 const u=URL.createObjectURL(new Blob([data.assets['pyodide.asm.js'],'\\n',data.assets['pyodide.js'],'\\n',data.worker],{type:'text/javascript'}))
 const w=new Worker(u)
 w.postMessage({assets:data.assets,code})
 return w
 })
 function collect(init){
 let results=[]
 workers.forEach((w,i)=>{
 w.onerror=()=>port.postMessage({error:'Worker could not start.'})
 w.onmessage=e=>{
 if(e.data.error)return port.postMessage({error:e.data.error})
 results[i]=e.data
 if(results[0]&&results[1])port.postMessage(init?{ready:true}:{outputs:results.map(x=>x.output)})
 }
 })
 }
 collect(true)
 port.onmessage=e=>{
 if(e.data===null){workers.forEach(w=>w.terminate());return}
 collect(false)
 workers.forEach(w=>w.postMessage(e.data))
 }
}
</script>`
export function Finder({ doc, log }) {
  const [reference, set] = useState(''),
    [kind, choose] = useState('array'),
    [result, show] = useState(null),
    [status, tell] = useState(''),
    [busy, wait] = useState(false)
  const stop = useRef()
  useEffect(() => {
    show(null)
    tell('')
    return () => stop.current?.()
  }, [doc.text, reference, kind])
  async function run(e) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const inputs = Array.from({ length: 30 }, () =>
      exampleInput(kind, Number(form.get('size')), Number(form.get('limit'))),
    )
    const frame = document.createElement('iframe'),
      channel = new MessageChannel(),
      port = channel.port1,
      abort = new AbortController()
    let timer, cancel
    const release = () => {
      clearTimeout(timer)
      abort.abort()
      port.postMessage(null)
      frame.remove()
      port.close()
    }
    stop.current = () => {
      cancel?.(Error('Stopped'))
      release()
    }
    function receive(ms) {
      return new Promise((resolve, reject) => {
        cancel = reject
        timer = setTimeout(
          () => reject(Error('Time limit reached. Workers stopped.')),
          ms,
        )
        port.onmessage = ({ data }) => {
          clearTimeout(timer)
          if (data.error) reject(Error(String(data.error).slice(0, 120)))
          else resolve(data)
        }
      })
    }
    wait(true)
    tell('Loading local Python…')
    show(null)
    try {
      const assets = Object.fromEntries(
        await Promise.all(
          [
            'pyodide.js',
            'pyodide.asm.js',
            'pyodide.asm.wasm',
            'python_stdlib.zip',
            'pyodide-lock.json',
          ].map(async (file) => {
            const res = await fetch(new URL('runtime/' + file, location.href), {
              signal: AbortSignal.any([
                abort.signal,
                AbortSignal.timeout(15000),
              ]),
              redirect: 'error',
            })
            if (
              !res.ok ||
              res.headers.get('content-type')?.includes('text/html')
            )
              throw Error('Local Python unavailable. Use the CodeTrace server.')
            return [file, await res.arrayBuffer()]
          }),
        ),
      )
      frame.hidden = true
      frame.sandbox = 'allow-scripts'
      const policy = document.createElement('meta')
      policy.httpEquiv = 'Content-Security-Policy'
      policy.content =
        "default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:; worker-src blob:; connect-src 'none'"
      frame.srcdoc = policy.outerHTML + bridge
      frame.onload = () =>
        frame.contentWindow.postMessage(
          { assets, worker: workerText, programs: [doc.text, reference] },
          '*',
          [channel.port2],
        )
      const ready = receive(20000)
      document.body.append(frame)
      await ready
      tell('Comparing outputs…')
      const mismatch = await findMismatch(kind, inputs, async (input) => {
        const answer = receive(1500)
        port.postMessage(input)
        const {
          outputs: [actual, expected],
        } = await answer
        return actual === expected ? null : { actual, expected }
      })
      show(mismatch)
      tell(
        mismatch
          ? 'Outputs differ'
          : 'No mismatch in 30 cases. This does not prove correctness.',
      )
    } catch (error) {
      tell(error.message)
    } finally {
      release()
      wait(false)
      stop.current = null
    }
  }
  return (
    <details className="panel finder">
      <summary>Find counterexample · Python</summary>
      {location.protocol === 'file:' ? (
        <p>
          Python execution is disabled in the standalone file. Start the local
          server to use this tool.
        </p>
      ) : (
        <form
          className="stack"
          onSubmit={run}
          onChange={() => {
            show(null)
            tell('')
          }}
        >
          <p>
            Compare the editor with a reference using 30 small random cases. Run
            only code you trust. Each pair gets 1.5 seconds. Use standard input
            and print.
          </p>
          <label>
            Brute-force Python
            <textarea
              required
              rows="4"
              maxLength={120000}
              disabled={busy}
              value={reference}
              onChange={(e) => {
                set(e.target.value)
                show(null)
              }}
            />
          </label>
          <label>
            Input format
            <select
              disabled={busy}
              value={kind}
              onChange={(e) => {
                choose(e.target.value)
                show(null)
              }}
            >
              <option value="array">Length, then integers on line two</option>
              <option value="integer">One integer</option>
              <option value="string">One string (a–c)</option>
            </select>
          </label>
          <div className="logpair">
            <label>
              Max size
              <input
                type="number"
                disabled={busy}
                name="size"
                required
                min="1"
                max="20"
                defaultValue="6"
              />
            </label>
            <label>
              Max value (from 0)
              <input
                type="number"
                disabled={busy}
                name="limit"
                required
                min="1"
                max="1000"
                defaultValue="10"
              />
            </label>
          </div>
          {busy ? (
            <button
              type="button"
              className="btn"
              onClick={() => stop.current?.()}
            >
              Stop comparison
            </button>
          ) : (
            <button className="btn primary" disabled={!doc.text.trim()}>
              Compare outputs
            </button>
          )}
          <p role="status">{status}</p>
          {result && (
            <>
              <pre>
                {'Input\n' +
                  result.input +
                  '\nYour output\n' +
                  result.actual +
                  '\nReference\n' +
                  result.expected}
              </pre>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  log({
                    ...doc,
                    note:
                      'Counterexample · check assumptions\nInput: ' +
                      result.input +
                      '\nGot: ' +
                      result.actual +
                      '\nExpected: ' +
                      result.expected,
                  })
                }
              >
                Log as mistake
              </button>
            </>
          )}
        </form>
      )}
    </details>
  )
}
