import React, { useState } from 'react'
import { SmallStats, Submissions } from './views'
import { Strategy, RoundFacts } from './rounds'
import { summary, unique, duration, byTag } from './analytics'
import { classify, fmt, types, evidence, verdicts } from './data'
import { explainAttempt } from './diagnostics'
import { CodeXml, ArrowUpRight } from 'lucide-react'
export function Detail({ ctx, modal }) {
  const { kind, name, ids, type } = modal
  const membership = new Set(ids)
  const rows =
    kind === 'pattern'
      ? ctx.rows.filter((x) => x.pattern === name)
      : kind === 'type'
        ? ctx.rows.filter((x) => x.type === type)
        : kind === 'round'
          ? ctx.rows.filter((x) => x.contest === name)
          : ctx.rows.filter((x) => membership.has(x.id))
  const t = rows[0]?.type
  const s = summary(rows)
  return (
    <div className="stack detail">
      {kind === 'round' ? (
        <>
          <SmallStats
            n={rows.length}
            items={[
              ['Solved', s.solved + '/' + s.attempted],
              ['Retries', s.retries],
              ['Failed', s.errors],
              ['Unsolved', s.abandoned],
            ]}
          />
          <RoundFacts round={{ ...s, rows }} />
          <Strategy round={{ ...s, rows, name }} history={ctx.history} />
          <h3>Acceptance times</h3>
          <p>
            {s.problems
              .filter((x) => x.ac)
              .sort((a, b) => a.ac.date.localeCompare(b.ac.date))
              .map((p) => p.ac.problem + ' (' + duration(p.ac.minute) + ')')
              .join(' → ') || 'No accepted attempts.'}
          </p>
          <h3>Problem timeline</h3>
          <p>
            Attempts in chronological order, measured from the start of the
            round. Unsolved problems are possible abandonments.
          </p>
          {s.problems
            .sort((a, b) => a.first.date.localeCompare(b.first.date))
            .map((p) => (
              <section className="panel timeline" key={p.first.problem}>
                <div className="spread">
                  <strong>{p.first.problem}</strong>
                  <span>
                    {p.ac
                      ? 'Solved in ' +
                        duration(p.ac.elapsed) +
                        (p.ac.estimated ? ' (est.)' : '')
                      : 'Unsolved'}
                  </span>
                </div>
                <div className="flex">
                  {p.rows.map((x) => (
                    <button
                      className={'badge ' + (x.ok ? 'Low' : 'High')}
                      key={x.id}
                      onClick={() => ctx.show({ kind: 'edit', id: x.id })}
                    >
                      {duration(x.minute)} · {x.verdict}
                    </button>
                  ))}
                </div>
              </section>
            ))}
        </>
      ) : (
        <>
          <SmallStats
            n={rows.length}
            items={[
              ['Submissions', rows.length],
              ['Problems', unique(rows, 'problem')],
              ['Contests', unique(rows, 'contest')],
              ['Topics', byTag(rows).length],
            ]}
          />
          {['type', 'pattern'].includes(kind) && types[t] && (
            <section className="panel guidance">
              <h3>Suggested objective</h3>
              <p>{types[t].action}</p>
            </section>
          )}
        </>
      )}
      <Submissions ctx={ctx} rows={rows} title="Evidence" limit={6} />
    </div>
  )
}
export function Edit({ ctx, id, close }) {
  const row = ctx.rows.find((x) => x.id === id)
  const [notes, setNotes] = useState(row.notes)
  const [source, before] = useState(row.source || ''),
    [fixed, after] = useState(row.fixed || '')
  const [override, set] = useState(row.override ?? '')
  const updates = {
    notes,
    detectedType:
      notes === row.notes && source === (row.source || '')
        ? row.detectedType
        : null,
    source,
    fixed: row.pairedWith && fixed === row.fixed ? '' : fixed,
    override: override === '' ? null : Number(override),
  }
  const current = classify({ ...row, ...updates, fixed })
  return (
    <form
      className="edit-form"
      onSubmit={(e) => {
        e.preventDefault()
        ctx.update(id, updates)
        close()
      }}
    >
      <div className="stack">
        <div>
          <h3>{row.problem}</h3>
          <p>
            {row.contest || 'Practice'} · {fmt(row.day, true)} ·{' '}
            {row.tags?.length ? row.tags.join(', ') : row.topic} ·{' '}
            {row.difficulty || 'Unrated'} {row.language && ' · ' + row.language}
          </p>
        </div>
        <section className="panel guidance">
          <h3 className={row.ok ? 'good' : 'bad'}>
            {row.ok ? verdicts[row.verdict] : evidence(row)}{' '}
            {!row.ok && (
              <small className="certainty">
                {current.confidence} confidence
              </small>
            )}
          </h3>
          {!row.ok && (
            <p>
              {types[current.type].name} · {current.reason}
            </p>
          )}
          {row.minute != null && (
            <p>
              Submitted at {duration(row.minute)} of {duration(row.duration)}
            </p>
          )}
        </section>
        {!row.ok && (
          <section className="panel guidance">
            <h3>In plain English</h3>
            <p>
              {explainAttempt({
                ...row,
                ...updates,
                source,
                fixed,
                ...current,
              })}
            </p>
          </section>
        )}
        {source && (
          <button
            type="button"
            className="btn"
            onClick={() =>
              ctx.review({ ...row, source, fixed, notes, ...current })
            }
          >
            <CodeXml />
            Open in code review
          </button>
        )}
        {row.ok && row.source && (
          <details className="codecompare">
            <summary>Accepted code</summary>
            <textarea rows={9} readOnly value={row.source} />
          </details>
        )}
        {row.url && (
          <a className="link" href={row.url} target="_blank" rel="noreferrer">
            View on Codeforces <ArrowUpRight size={16} />
          </a>
        )}
      </div>
      <div className="stack">
        <label>
          Review notes
          <textarea
            maxLength={120000}
            rows="4"
            value={notes}
            placeholder="Describe the failing test or fix, e.g. integer overflow in the sum"
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>
        {!row.ok && (
          <details open className="codecompare">
            <summary>Compare code before and after a fix</summary>
            <p>
              {row.pairedWith && row.fixed === fixed
                ? 'Compared with accepted submission #' +
                  row.pairedWith +
                  ' for the same problem and language. Verify the suggested cause before relying on it.'
                : 'Paste changed lines to check likely causes. Code stays in your browser and is never executed.'}
            </p>
            <label>
              Failed code
              <textarea
                placeholder="for (int i = 0; i <= n; i++)"
                rows="3"
                value={source}
                onChange={(e) => before(e.target.value)}
              />
            </label>
            <label>
              Accepted code
              <textarea
                placeholder="for (int i = 0; i < n; i++)"
                rows="3"
                value={fixed}
                onChange={(e) => after(e.target.value)}
              />
            </label>
          </details>
        )}
        {!row.ok && (
          <label>
            Classification
            <select value={override} onChange={(e) => set(e.target.value)}>
              <option value="">
                {updates.detectedType != null
                  ? 'Automatic from Code review'
                  : 'Automatic from notes, code or verdict'}
              </option>
              {types.map((t, i) => (
                <option key={i} value={i}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <button className="btn primary">Save review</button>
      </div>
    </form>
  )
}
