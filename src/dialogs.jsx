import { sourceExtensions, sourceLanguage, languages } from './diagnostics'
import React, { useRef, useLayoutEffect, useState } from 'react'
import {
  ArrowLeft,
  Check,
  X,
  ArrowRight,
  FileUp,
  CodeXml,
  Download,
  LoaderCircle,
} from 'lucide-react'
import { readSources, makeDocument } from './review'
import { loadHistory } from './codeforces'
import { parseHistory, csv, fromCF } from './data'
import { save } from './views'
export function Modal({ access, title, children, wide, back, hide, close }) {
  const ref = useRef()
  useLayoutEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      dialog.close()
      document.body.style.overflow = ''
    }
  }, [])
  return (
    <dialog
      aria-label={access ? undefined : title}
      aria-labelledby={access ? 'access-title' : undefined}
      className={access ? 'access-dialog' : wide ? 'wide' : ''}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        hide()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div>
        {!access && (
          <div className="dialogtitle spread">
            <h2>
              {back && (
                <button className="icon" aria-label="Back" onClick={hide}>
                  <ArrowLeft />
                </button>
              )}
              {title}
            </h2>
            <button className="icon" aria-label="Close" onClick={close}>
              <X />
            </button>
          </div>
        )}
        <div className="dialogbody">{children}</div>
      </div>
    </dialog>
  )
}
const exampleHistory = {
  user: { handle: 'example' },
  contests: [
    {
      contest_id: 42,
      name: 'Practice round',
      start_time: '2025-01-10T18:00:00+05:30',
      duration_minutes: 120,
    },
  ],
  submissions: [
    {
      submission_id: 1,
      contest_id: 42,
      problem_id: '42A',
      title: 'Range sum',
      difficulty: 900,
      tags: ['math'],
      language: 'C++',
      minutes_from_start: 8,
      verdict: 'WRONG_ANSWER',
      source_code: 'int total = 0;',
    },
    {
      submission_id: 2,
      contest_id: 42,
      problem_id: '42A',
      title: 'Range sum',
      difficulty: 900,
      tags: ['math'],
      language: 'C++',
      minutes_from_start: 13,
      verdict: 'ACCEPTED',
      source_code: 'long long total = 0;',
    },
  ],
}
// React Bits Stepper, with native list semantics and Lucide in place of Hugeicons.
function ImportStepper({ current }) {
  return (
    <ol className="stepper" aria-label="Import progress">
      {['Source', 'Preview', 'Import'].map((title, index) => {
        const status =
          index < current
            ? 'complete'
            : index === current
              ? 'active'
              : 'upcoming'
        return (
          <li
            key={title}
            data-status={status}
            aria-current={status === 'active' ? 'step' : undefined}
          >
            <span className="stepper__badge" aria-hidden="true">
              {status === 'complete' ? <Check size={14} /> : index + 1}
            </span>
            {title}
          </li>
        )
      })}
    </ol>
  )
}
export function Import({ replace, profile, add, handle }) {
  const offline = location.protocol === 'file:'
  const lookup = useRef(null)
  useLayoutEffect(() => () => lookup.current?.abort(), [])
  const [isSource, setSource] = useState(false)
  const [file, set] = useState(handle && !offline ? 0 : 1),
    [error, warn] = useState(''),
    [busy, wait] = useState(false),
    [pending, stage] = useState(null)
  async function submit(e) {
    e?.preventDefault()
    if (busy) return
    warn('')
    wait(true)
    try {
      if (!file) {
        const name = e.currentTarget.elements.handle.value.trim()
        lookup.current = new AbortController()
        const { signal } = lookup.current
        let received = 0
        const progress = (count) => {
          received = count
        }
        const history = await loadHistory(name, signal, progress).catch(
          (error) => {
            // The mirror remains usable during a Worker outage.
            if (received || signal.aborted) throw error
            return loadHistory(name, signal, progress, true)
          },
        )
        stage({ data: fromCF(history), profile: '@' + name })
        return
      }
      if (file === 2) {
        add(await readSources([...e.currentTarget.elements.file.files]))
        return
      }
      if (file) {
        const f = e.currentTarget.elements.file.files[0]
        if (sourceLanguage(f.name)) {
          add(await readSources([f]))
          return
        }
        if (f.size > 8000000) throw Error('File is larger than 8 MB.')
        const { data, handle } = parseHistory(
          await f.text(),
          /\.json$/i.test(f.name),
        )
        stage({ data, profile: handle ? '@' + handle : f.name })
      }
    } catch (err) {
      warn(err.message)
    } finally {
      wait(false)
    }
  }
  const contests = pending
    ? new Set(pending.data.map((x) => x.contest).filter(Boolean)).size
    : 0
  return pending ? (
    <div className="stack">
      {<ImportStepper current={1} />}
      <h3>{pending.profile}</h3>
      <p>
        Ready to analyze {pending.data.length}{' '}
        {pending.data.length === 1 ? 'submission' : 'submissions'} across{' '}
        {contests} {contests === 1 ? 'contest' : 'contests'}.{' '}
        {pending.data.filter((x) => x.verdict === 'AC').length} accepted ·{' '}
        {pending.data.filter((x) => x.verdict !== 'AC').length} unsuccessful.
      </p>
      <p>
        {'New submissions will be added to ' +
          profile +
          '. Existing notes and goals are kept.'}
      </p>
      <button className="btn primary" onClick={() => replace(pending)}>
        Import and analyze <ArrowRight />
      </button>
      <button className="btn" onClick={() => stage(null)}>
        Back
      </button>
    </div>
  ) : (
    <form onSubmit={submit} className="stack" aria-busy={busy}>
      {file !== 2 && !isSource && <ImportStepper current={0} />}
      <div className="tabs importtabs">
        {['Codeforces', 'CSV / JSON', 'Code files'].map((t, i) => (
          <button
            key={t}
            type="button"
            disabled={busy || (offline && i === 0)}
            aria-pressed={file === i}
            className={file === i ? 'active' : ''}
            onClick={() => {
              set(i)
              setSource(false)
              warn('')
            }}
          >
            {t}
          </button>
        ))}
      </div>
      {offline && (
        <p>Guest mode uses local files. Codeforces handle lookup is offline.</p>
      )}
      {file === 2 ? (
        <div className="stack" key="code">
          <label className="drop">
            <FileUp />
            <strong>Choose one or more source files</strong>
            <input
              type="file"
              name="file"
              accept={sourceExtensions}
              multiple
              required
              onChange={() => warn('')}
            />
          </label>
          <p>
            Review {Object.values(languages).join(', ')} in the editor. Source
            files open in their own tabs and keep your contest history intact.
          </p>
          <button
            className="link"
            type="button"
            onClick={() => add([makeDocument()])}
          >
            <CodeXml size={16} />
            Start with a blank file
          </button>
        </div>
      ) : file ? (
        <>
          <label className="drop">
            <FileUp />
            <strong>Choose a CSV or JSON file</strong>
            <input
              type="file"
              name="file"
              onChange={(e) => {
                warn('')
                setSource(sourceLanguage(e.target.files[0]?.name || ''))
              }}
              required
              accept={'.csv,.json,' + sourceExtensions}
            />
          </label>
          <p>
            Upload a CSV or JSON list with date, problem and verdict, or a JSON
            object with contests and submissions. BugLens matches contest IDs
            and uses start_time plus minutes_from_start to date each attempt.
          </p>
          <p>
            Include source_code to compare failed attempts with later accepted
            solutions. Files are processed in your browser.
          </p>
          <div className="flex" style={{ flexWrap: 'wrap', gap: '14px' }}>
            <button
              className="link"
              type="button"
              onClick={() =>
                save(
                  JSON.stringify(exampleHistory, null, 2),
                  'buglens-example.json',
                  'application/json',
                )
              }
            >
              <Download size={16} />
              Download example JSON
            </button>
            <button
              className="link"
              type="button"
              onClick={() =>
                save(
                  csv([
                    {
                      date: '2025-01-10',
                      problem: 'Range sum',
                      verdict: 'AC',
                      topic: 'Math',
                    },
                  ]),
                  'buglens-example.csv',
                )
              }
            >
              <Download size={16} />
              Download example CSV
            </button>
          </div>
        </>
      ) : (
        <>
          <label>
            Codeforces handle
            <input
              name="handle"
              required
              maxLength={32}
              autoComplete="off"
              disabled={busy}
            />
          </label>
          <p>
            Preview up to 25,000 recent public submissions. The handle goes to
            Codeforces through the BugLens proxy or directly if the proxy is
            unavailable.
          </p>
        </>
      )}
      {error && (
        <p className="bad" role="alert">
          {error}
        </p>
      )}
      <button className="btn primary" disabled={busy}>
        {busy ? (
          <>
            <LoaderCircle className="spin" />
            Loading submissions…
          </>
        ) : (
          <>
            {file === 2 || (file && isSource)
              ? 'Open in code review'
              : 'Preview import'}
          </>
        )}
      </button>
    </form>
  )
}
