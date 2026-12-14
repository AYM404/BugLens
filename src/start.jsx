import React from 'react'
import {
  FileCode2,
  Upload,
  UserPlus,
  ArrowUpRight,
  HardDrive,
} from 'lucide-react'
import { TraceStack } from './art'
import { Metrics } from './charts'
import { types, verdicts } from './data'
import { uid } from './workspace'
import { languages } from './diagnostics'
export function Start({ ctx, page }) {
  const [title, prompt] = [
    [
      'Start with your submissions',
      'Import your Codeforces history or a CSV or JSON file to see solve times, acceptance rates and recurring mistakes.',
    ],
    [
      'Find patterns in failed attempts',
      'Import your submissions or log a practice result. Review the evidence and add notes to classify a mistake.',
    ],
    [
      'Compare completed contests',
      'Import contest history with round names, start times and verdicts to compare results and retries.',
    ],
    [
      'Build your practice history',
      'Log a practice result or import previous attempts to see which problems to retry.',
    ],
    [
      'Build a diagnostic report',
      'Add submissions to see recurring mistakes and turn findings into a practice plan.',
    ],
  ][page]
  return (
    <div className="stack start">
      <section className="panel onboarding">
        <div>
          <h2>{title}</h2>
          <p>{prompt}</p>
          <div className="tools">
            <button
              className="btn primary"
              onClick={() => ctx.show({ kind: 'import' })}
            >
              <Upload />
              Import history
            </button>
            <button className="btn" onClick={() => ctx.go(5)}>
              <FileCode2 />
              Code review
            </button>
          </div>
          <div className="preview-options">
            <button
              className="link"
              onClick={() => ctx.show({ kind: 'import', preset: 'tourist' })}
            >
              Try a public handle
            </button>
            <button className="link" onClick={ctx.trySample}>
              Load sample data
            </button>
          </div>
        </div>
        <TraceStack />
      </section>
      {page === 0 && <Metrics ctx={ctx} />}
      <div className="local-note spread">
        <span className="flex">
          <HardDrive size={16} />
          History and notes stay in this browser.
        </span>
        <button className="link" onClick={() => ctx.show({ kind: 'profiles' })}>
          Manage profiles <ArrowUpRight />
        </button>
      </div>
    </div>
  )
}

export function LogAttempt({ doc, save }) {
  function submit(e) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const value = (k) => String(f.get(k) || '').trim()
    const id = uid()
    save({
      data: [
        {
          id,
          submissionId: id,
          problem: value('problem'),
          date: new Date().toISOString(),
          contest: '',
          verdict: value('verdict'),
          topic: value('topic') || 'Untagged',
          difficulty: Number(value('difficulty')) || null,
          notes: value('notes'),
          override:
            value('verdict') !== 'AC' && value('category')
              ? Number(value('category'))
              : null,
          minute: null,
          duration: null,
          elapsed: value('elapsed') ? Number(value('elapsed')) : null,
          source: doc?.text || '',
          language: languages[doc?.lang] || '',
          fixed: '',
        },
      ],
    })
  }
  return (
    <form className="stack" onSubmit={submit}>
      <p>
        Record the result from your judge or practice session.
        {doc ? ' This saves a copy of your current code with the attempt.' : ''}
      </p>
      <label>
        Problem name
        <input
          name="problem"
          placeholder="Problem name or ID"
          defaultValue={doc?.name || ''}
          required
          pattern=".*\S.*"
          maxLength={180}
        />
      </label>
      <label>
        Verdict
        <select name="verdict" defaultValue={doc?.note ? 'WA' : ''} required>
          <option value="" disabled>
            Choose a result
          </option>
          {Object.entries(verdicts).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      {doc?.note && (
        <label>
          Suggested category
          <select name="category" defaultValue="2">
            <option value="">Use automatic rules</option>
            {types.map((item, i) => (
              <option key={item.name} value={i}>
                {item.name}
              </option>
            ))}
          </select>
          <small>
            A mismatch alone cannot establish the cause. Change the suggestion
            before saving if needed.
          </small>
        </label>
      )}
      <label>
        Topic (optional)
        <input name="topic" placeholder="e.g. Arrays" maxLength={70} />
      </label>
      <div className="logpair">
        <label>
          Difficulty (optional)
          <input type="number" name="difficulty" min="1" placeholder="Rating" />
        </label>
        <label>
          Minutes (optional)
          <input
            type="number"
            name="elapsed"
            min="0"
            step="any"
            placeholder="Time spent"
          />
        </label>
      </div>
      <label>
        Review notes (optional)
        <textarea
          rows="2"
          name="notes"
          defaultValue={doc?.note ?? ''}
          placeholder="What went wrong or what helped?"
        />
      </label>
      <button className="btn primary">Save attempt</button>
    </form>
  )
}
export function Profiles({ project, change, profiles }) {
  const others = profiles.filter((x) => x.key !== project.key)
  return (
    <div className="stack">
      <p>
        Profiles keep progress separate on this browser. Anyone using this
        browser profile can switch between them. Download unsaved editor files
        before switching.
      </p>
      <div className="stack">
        {others.map((x) => (
          <button className="btn" key={x.key} onClick={() => change(x.key)}>
            {x.name}
          </button>
        ))}
      </div>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          const name = new FormData(e.currentTarget).get('name').trim()
          if (!name) return
          change(null, name)
        }}
      >
        <label>
          New profile name
          <input
            name="name"
            placeholder="Choose a display name"
            required
            maxLength={42}
            pattern=".*\S.*"
          />
        </label>
        <button className="btn primary">
          <UserPlus />
          Start with zero progress
        </button>
      </form>
    </div>
  )
}
