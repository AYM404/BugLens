import { sourceExtensions, sourceLanguage, languages } from './diagnostics'
import React, { useRef, useEffect, useState } from 'react'
import {
  ArrowLeft,
  X,
  ArrowRight,
  FileUp,
  CodeXml,
  Download,
  LoaderCircle,
} from 'lucide-react'
import { readSources, makeDocument } from './review'
import { parseHistory, csv, fromCF } from './data'
import { loadHistory } from './codeforces'
import { save } from './views'
export function Modal({ title, children, wide, back, hide, close }) {
  const ref = useRef()
  useEffect(() => {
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
      aria-label={title}
      className={wide ? 'wide' : ''}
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
export function Import({ replace, profile, add, preset }) {
  const [isSource, setSource] = useState(false)
  const [file, set] = useState(0),
    [error, warn] = useState(''),
    [handle, type] = useState(preset || ''),
    [busy, wait] = useState(false),
    [pending, stage] = useState(null)
  const [count, progress] = useState(0)
  const controller = useRef(new AbortController())
  useEffect(() => () => controller.current.abort(), [])
  useEffect(() => {
    if (preset) submit()
  }, [])
  async function submit(e) {
    e?.preventDefault()
    warn('')
    wait(true)
    try {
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
      } else {
        controller.current = new AbortController()
        progress(0)
        const payload = await loadHistory(
          handle.trim(),
          controller.current.signal,
          progress,
        )
        stage({ profile: '@' + handle.trim(), data: fromCF(payload) })
      }
    } catch (err) {
      if (err.name === 'AbortError') {
        warn('Import cancelled. No changes saved.')
        return
      }
      warn(
        file
          ? err.message
          : 'Check the handle or try again later. ' +
              (err.message || 'Codeforces unavailable.'),
      )
    } finally {
      wait(false)
    }
  }
  return pending ? (
    <div className="stack">
      <h3>{pending.profile}</h3>
      <p>
        {count === 25000 && !file && 'Reached the 25,000-record limit. '}Ready
        to analyze {pending.data.length} submissions across{' '}
        {new Set(pending.data.map((x) => x.contest).filter(Boolean)).size}{' '}
        contests. {pending.data.filter((x) => x.verdict === 'AC').length}{' '}
        accepted · {pending.data.filter((x) => x.verdict !== 'AC').length}{' '}
        unsuccessful.
      </p>
      <p>
        {preset
          ? 'This temporary preview keeps your profile separate.'
          : 'New submissions will be added to ' +
            profile +
            '. Existing notes and goals are kept.'}
      </p>
      <button className="btn primary" onClick={() => replace(pending)}>
        {preset ? 'Open public preview' : 'Import and analyze'} <ArrowRight />
      </button>
      <button className="btn" onClick={() => stage(null)}>
        Back
      </button>
    </div>
  ) : (
    <form onSubmit={submit} className="stack" aria-busy={busy}>
      {!preset && (
        <div className="tabs importtabs">
          {['Codeforces', 'CSV / JSON', 'Code files'].map((t, i) => (
            <button
              key={t}
              type="button"
              disabled={busy}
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
            object with contests and submissions. CodeTrace matches contest IDs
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
                  'codetrace-example.json',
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
                  'codetrace-example.csv',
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
              required
              placeholder="e.g. tourist"
              value={handle}
              disabled={busy}
              onChange={(e) => type(e.target.value)}
              maxLength="32"
              pattern="[a-zA-Z0-9_.\-]+"
            />
          </label>
          <p>
            Analyze up to 25,000 recent public submissions from completed rounds
            and practice. Public verdicts may need review notes for accurate
            classification.{' '}
            {location.protocol === 'file:' &&
              'Use the local server for reliable Codeforces access. File imports work offline.'}
          </p>
        </>
      )}
      {error && (
        <p className="bad" role="alert">
          {error}
        </p>
      )}
      {busy && file === 0 && (
        <div className="spread">
          <span role="status">
            {count.toLocaleString('en-US')} public records received · up to
            25,000
          </span>
          <button
            type="button"
            className="btn"
            onClick={() => controller.current.abort()}
          >
            Cancel import
          </button>
        </div>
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
