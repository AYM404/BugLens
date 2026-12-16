import React, { useState } from 'react'
import {
  FileCode2,
  Upload,
  UserPlus,
  ArrowUpRight,
  HardDrive,
} from 'lucide-react'
import { LensArt } from './art'
import { GradientText } from './overview'
import { Metrics } from './charts'
import { types, verdicts } from './data'
import { uid } from './workspace'
import { languages } from './diagnostics'
export function Start({ ctx, page }) {
  const [title, prompt] = [
    [
      'Start with your submissions',
      'Import a CSV or JSON history file to see solve times, acceptance rates and recurring mistakes.',
    ],
    [
      'Find patterns in failed attempts',
      'Import your submissions or log a practice result. Review the evidence and add notes to classify a mistake.',
    ],
    null,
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
          <h2>
            <GradientText>{title}</GradientText>
          </h2>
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
              onClick={() => ctx.show({ kind: 'import' })}
              title="Handle lookup is offline. Import a saved history file."
            >
              Try a public handle <ArrowUpRight />
            </button>
            <button className="link" onClick={ctx.trySample}>
              Load sample data <ArrowUpRight />
            </button>
          </div>
        </div>
        <LensArt />
      </section>
      {page === 0 && <Metrics ctx={ctx} />}
      <div className="local-note spread">
        <span className="flex">
          <HardDrive size={16} />
          History and notes stay in this browser.
        </span>
        {!ctx.signedIn && (
          <button
            className="link"
            onClick={() => ctx.show({ kind: 'profiles' })}
          >
            Manage profiles <ArrowUpRight />
          </button>
        )}
      </div>
    </div>
  )
}

export function LogAttempt({ doc, save }) {
  const suggested =
    doc?.suggestion ||
    (doc?.note
      ? {
          verdict: 'WA',
          category: 2,
          notes: doc.note,
          origin: 'the Python comparison',
        }
      : { verdict: '', category: '', notes: '' })
  const [verdict, setVerdict] = useState(suggested.verdict)
  const [category, setCategory] = useState(suggested.category)
  const [notes, setNotes] = useState(suggested.notes)
  function changeVerdict(next) {
    setVerdict(next)
    if (!doc) return
    if (next === suggested.verdict) {
      setCategory(suggested.category)
      if (!notes) setNotes(suggested.notes)
    } else {
      setCategory(
        { TLE: 4, MLE: 4, CE: 1, PE: 1 }[next] ??
          (!suggested.verdict ? suggested.category : ''),
      )
      if (next === 'AC' && notes === suggested.notes) setNotes('')
    }
  }
  const optionalFields = (
    <>
      {' '}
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
    </>
  )
  function submit(e) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const value = (k) => String(f.get(k) || '').trim()
    const id = uid()
    const selected =
      !doc || verdict === 'AC' || category === '' ? null : Number(category)
    const detected =
      selected != null &&
      selected === suggested.category &&
      (!suggested.verdict || verdict === suggested.verdict)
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
          detectedType: detected ? selected : null,
          override: detected ? null : selected,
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
        {suggested.origin
          ? 'Filled from ' +
            suggested.origin +
            '. You can edit the details before saving.'
          : doc
            ? 'Choose the judge result. A local run alone cannot confirm acceptance.'
            : 'Record the result from your judge or practice session.'}
        {doc && ' This saves a copy of your current code.'}
      </p>
      <label>
        Problem name
        <input
          name="problem"
          placeholder="Problem name or ID"
          defaultValue={doc?.problem || doc?.name || ''}
          required
          pattern=".*\S.*"
          maxLength={180}
        />
      </label>
      <label>
        Verdict
        <select
          name="verdict"
          value={verdict}
          onChange={(e) => changeVerdict(e.target.value)}
          required
        >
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
      {doc && verdict !== 'AC' && (
        <label>
          Error category
          <select
            name="category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">Use automatic rules</option>
            {types.map((item, i) => (
              <option key={item.name} value={i}>
                {item.name}
              </option>
            ))}
          </select>
          {doc.note && (
            <small>A mismatch alone cannot establish the cause.</small>
          )}
          {!suggested.verdict && suggested.origin && !verdict && (
            <small>
              Choose the result. A warning alone doesn’t establish a failure.
            </small>
          )}
        </label>
      )}
      <label>
        Review notes (optional)
        <textarea
          rows={suggested.notes ? 4 : 2}
          name="notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="What went wrong or what helped?"
        />
      </label>
      {doc?.suggestion ? (
        <details className="codecompare">
          <summary>Topic, difficulty and time (optional)</summary>
          <div className="stack">{optionalFields}</div>
        </details>
      ) : (
        optionalFields
      )}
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
