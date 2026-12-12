import React from 'react'
import { FileCode2, Upload, Plus, UserPlus } from 'lucide-react'
import { Metrics } from './charts'
import { verdicts } from './data'
import { listProfiles, uid } from './workspace'
import { languages } from './diagnostics'
export function Start({ ctx, page }) {
  const intro = [
    'Start tracking your performance',
    'Find patterns in your mistakes',
    'Analyze your first contest',
    'Log your first practice attempt',
    'Create your first report',
  ][page]
  return (
    <div className="stack">
      {page === 0 && <Metrics ctx={ctx} />}
      <section className="panel onboarding">
        <h2>{intro}</h2>
        <p>
          Import previous submissions or record a practice result. Your
          dashboard and reports update as you add attempts.
        </p>
        <div className="halves">
          <button onClick={() => ctx.show({ kind: 'import' })}>
            <span className="tile">
              <Upload size={20} />
            </span>
            <strong>Import history</strong>
            <small>Use your Codeforces handle or a CSV or JSON file.</small>
          </button>
          <button onClick={() => ctx.show({ kind: 'log' })}>
            <span className="tile">
              <Plus size={21} />
            </span>
            <strong>Log practice</strong>
            <small>Record a problem, its verdict and what you learned.</small>
          </button>
        </div>
        <button className="link" onClick={() => ctx.go(5)}>
          <FileCode2 />
          Write or upload code for review
        </button>
      </section>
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
        <select name="verdict" defaultValue="" required>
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
          placeholder="What went wrong or what helped?"
        />
      </label>
      <button className="btn primary">Save attempt</button>
    </form>
  )
}
export function Profiles({ project, change }) {
  const others = listProfiles().filter((x) => x.key !== project.key)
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
