import React, { useState, useRef, useEffect } from 'react'
import { Play, Square, Terminal, LoaderCircle } from 'lucide-react'
import { execute, warm } from './runner.js'
import { maxLength } from './diagnostics.js'

const engines = {
  cpp: 'Clang · C++',
  c: 'Clang · C',
  java: 'Java · TeaVM',
  py: 'Python · Pyodide',
  js: 'JavaScript · Worker',
  ts: 'TypeScript · Strict',
  sql: 'SQLite · In memory',
}

function errorLocation(text, lang, stderr) {
  const m =
    lang === 'py'
      ? [...stderr.matchAll(/File "main.py", line (\d+)/g)].at(-1)
      : lang === 'ts'
        ? stderr.match(/main\.ts\((\d+),(\d+)\)/)
        : stderr.match(/(?:main\.(?:cpp|c|js)|[\w$]+\.java):(\d+)(?::(\d+))?/)
  if (!m) return
  const rows = text.split('\n')
  const line = Number(m[1]),
    row = rows[line - 1]
  if (row == null) return
  const column = Math.min(row.length + 1, Number(m[2]) || 1)
  const from =
    rows.slice(0, line - 1).reduce((sum, r) => sum + r.length + 1, 0) +
    column -
    1
  return { line, column, from, to: Math.min(text.length, from + 1) }
}

export function Console({
  inputRevision,
  doc,
  jump,
  result,
  show,
  setRunning,
}) {
  const [compiled, remember] = useState(null)
  const binary = compiled?.doc === doc ? compiled.binary : null
  const [input, setInput] = useState('')
  const [busy, progress] = useState('')
  useEffect(() => {
    setRunning(Boolean(busy))
  }, [busy, setRunning])
  useEffect(() => {
    if (busy || binary) return
    let release
    const timer = setTimeout(() => {
      release = warm(doc.lang)
    }, 300)
    return () => {
      clearTimeout(timer)
      release?.()
    }
  }, [doc.lang, busy, binary])
  const job = useRef()
  const panel = useRef()
  useEffect(() => {
    show(null)
    remember(null)
    progress('')
    return () => {
      setRunning(false)
      job.current?.abort()
      job.current = null
    }
  }, [doc.text, doc.lang, doc.id, show, setRunning])
  async function run() {
    if (job.current) return
    const controller = new AbortController()
    job.current = controller
    const ms = {
      cpp: 45000,
      c: 45000,
      java: 45000,
      py: 25000,
      ts: 20000,
      sql: 10000,
      js: 4000,
    }[doc.lang]
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(ms)])
    progress('Loading ' + engines[doc.lang] + '…')
    show(null)
    panel.current.scrollIntoView({ behavior: 'instant', block: 'nearest' })
    try {
      const value = await execute(
        doc,
        input,
        signal,
        progress,
        binary,
        (artifact) => {
          if (job.current === controller) remember({ doc, binary: artifact })
        },
      )
      if (job.current === controller) show(value)
    } catch (e) {
      if (job.current === controller)
        show({
          status: signal.aborted
            ? controller.signal.aborted
              ? 'Stopped'
              : 'Time limit reached'
            : 'Runner unavailable',
          stderr: signal.aborted
            ? controller.signal.aborted
              ? 'Execution cancelled.'
              : 'Stopped after ' + ms / 1000 + ' seconds, including startup.'
            : e.message,
        })
    } finally {
      if (job.current === controller) {
        job.current = null
        progress('')
      }
    }
  }
  const location =
    result?.stderr && errorLocation(doc.text, doc.lang, result.stderr)
  const success = result?.status === 'Finished'
  const error = result?.stderr || ''
  const hint =
    !success &&
    (/out of bounds|out of range|ArrayIndexOutOfBounds/i.test(error)
      ? 'Check the index against the current length. A zero-based loop must stop before the length.'
      : /division by zero|ZeroDivisionError|divide by zero/i.test(error)
        ? 'Check the divisor before dividing. Handle zero separately.'
        : /nullpointer|undefined|reading properties of null/i.test(error)
          ? 'Check that the value exists before reading its properties.'
          : /no such table/i.test(error)
            ? 'Each run starts empty. Include CREATE TABLE and any test rows in the same file.'
            : null)
  return (
    <form
      id="program-console"
      data-compiled={Boolean(binary)}
      onSubmit={(e) => {
        e.preventDefault()
        run()
      }}
      className="panel runpanel"
      ref={panel}
      aria-label="Program console"
    >
      <div className="spread runhead">
        <h2>
          <Terminal size={18} /> Console{' '}
          <small>
            {engines[doc.lang]}
            {binary ? ' · Compiled' : ''}
          </small>
        </h2>
        {busy ? (
          <button
            key="stop"
            type="button"
            className="btn small"
            onClick={(e) => {
              e.preventDefault()
              job.current?.abort()
            }}
          >
            <Square />
            Stop
          </button>
        ) : (
          <button
            className="btn small primary"
            key="run"
            type="submit"
            disabled={!doc.text.trim() || doc.text.length > maxLength}
          >
            <Play />
            Run
          </button>
        )}
      </div>
      <div
        className={'transcript runbody ' + (doc.lang === 'sql' ? 'query' : '')}
      >
        {doc.lang !== 'sql' && (
          <label>
            Standard input
            <div className="prompt">
              <span aria-hidden="true">❯</span>
              <textarea
                aria-label="Standard input"
                rows={Math.min(9, input.split('\n').length + 1)}
                maxLength={120000}
                value={input}
                readOnly={!!busy}
                onChange={(e) => {
                  inputRevision.current++
                  setInput(e.target.value)
                  show(null)
                }}
                spellCheck={false}
                placeholder={
                  ['ts', 'js'].includes(doc.lang)
                    ? 'Read with stdin or readline()'
                    : 'Optional input, one line at a time'
                }
              />
            </div>
          </label>
        )}
        <div className="runoutput">
          <div className="spread">
            <span>Output</span>
            <span
              role="status"
              className={
                'runstatus ' + (result ? (success ? 'passed' : 'failed') : '')
              }
            >
              {busy ? (
                <>
                  <LoaderCircle className="spin" size={15} /> {busy}
                </>
              ) : (
                result?.status || 'Ready'
              )}
            </span>
          </div>
          <div className="runlog">
            {!result && (
              <span>
                {busy
                  ? 'Waiting for output…'
                  : doc.lang === 'sql'
                    ? 'Run the query against a fresh SQLite database.'
                    : 'Run the current file to see output and errors.'}
              </span>
            )}
            {result?.stdout && <pre>{result.stdout}</pre>}
            {success && !result.stdout && <span>No standard output.</span>}
            {result?.stderr && <pre className="stderr">{result.stderr}</pre>}
            {hint && <p className="runhint">{hint}</p>}
            {result && (
              <div className="spread">
                <small>
                  {result.exitCode != null &&
                  ['Finished', 'Runtime error'].includes(result.status)
                    ? 'Exit code ' + result.exitCode
                    : ''}
                </small>
                {location && (
                  <button
                    type="button"
                    className="link"
                    onClick={() => jump(location)}
                  >
                    Go to line {location.line}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
      <p className="privacy">
        Run only trusted code. Programs run in your browser. The first run may
        take a moment to load the compiler.
      </p>
    </form>
  )
}
