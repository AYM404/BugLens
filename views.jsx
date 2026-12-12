import React, { useState } from 'react'
import { explainAttempt } from './diagnostics'
import {
  Search,
  ChevronRight,
  ArrowRight,
  Brackets,
  CodeXml,
  BrainCircuit,
  Binary,
  Timer,
  HelpCircle,
  ChevronLeft,
  ArrowUpRight,
  Printer,
  Target,
  ChartNoAxesCombined,
  Download,
  AlertTriangle,
} from 'lucide-react'
import { fmt, types, verdicts, classify } from './data'
import {
  group,
  unique,
  percent,
  summary,
  pressure,
  levels,
  contestStats,
  patterns,
  insights,
  duration,
  stats,
} from './analytics'
import { InfoTip, Menu } from './charts'

export function save(content, name, mime = 'text/csv') {
  const url = URL.createObjectURL(new Blob([content], { type: mime }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export function Empty({ children }) {
  return (
    <div className="empty">
      {children || 'No records in this period. Try a longer date range.'}
    </div>
  )
}
export function Page({ data, render, limit = 10 }) {
  const [page, set] = useState(0)
  const max = Math.ceil(data.length / limit) - 1
  if (max < 0) return <Empty>No matching records.</Empty>
  const n = Math.min(max, page)
  return (
    <>
      {data.slice(n * limit, n * limit + limit).map(render)}
      {max > 0 && (
        <div className="pager">
          <span>
            {n * limit + 1}–{Math.min(data.length, (n + 1) * limit)} of{' '}
            {data.length}
          </span>
          <button
            className="icon"
            disabled={!n}
            onClick={() => set(n - 1)}
            aria-label="Previous page"
          >
            <ChevronLeft />
          </button>
          <button
            className="icon"
            disabled={n === max}
            onClick={() => set(n + 1)}
            aria-label="Next page"
          >
            <ChevronRight />
          </button>
        </div>
      )}
    </>
  )
}
const icons = [Brackets, CodeXml, BrainCircuit, Binary, Timer, HelpCircle]
export function PatternTable({ ctx, all = false }) {
  const { rows, go, show } = ctx
  const pats = patterns(rows).filter((p) => p.problems > 1 && p.type !== 5)
  return (
    <section className="panel table patterns">
      <div className="spread">
        <h2>
          Recurring mistakes{' '}
          <InfoTip>
            Patterns on at least two problems. Impact is high from 15 problems
            or 7 contests, medium from 3 problems, and low otherwise.
          </InfoTip>
        </h2>
        {!all && (
          <button className="link" onClick={() => go(1)}>
            View all <ChevronRight />
          </button>
        )}
      </div>
      <div className="pattern grid labels">
        <span>Mistake pattern</span>
        <span>Occurrences</span>
        <span>Impact</span>
        <span />
      </div>
      {!pats.length && (
        <Empty>
          No recurring mistakes identified. Review unclassified failures to find
          patterns.
        </Empty>
      )}
      {(all ? pats : pats.slice(0, 4)).map((p) => {
        const Icon = icons[p.type]
        return (
          <button
            className="pattern grid item"
            key={p.name}
            onClick={() => show({ kind: 'pattern', name: p.name })}
          >
            <span className="withicon">
              <span className="tile" style={{ '--tone': types[p.type].color }}>
                <Icon size={17} />
              </span>
              <span>
                {p.name}
                {all && (
                  <small>
                    {p.topics
                      .slice(0, 3)
                      .map((x) => x[0])
                      .join(' · ')}
                  </small>
                )}
              </span>
            </span>
            <span>
              {p.rows.length}
              {all && (
                <small>
                  {p.problems} problems · {p.contests} contests
                </small>
              )}
            </span>
            <span className={'badge ' + p.impact}>{p.impact}</span>
            <ChevronRight size={16} />
          </button>
        )
      })}
    </section>
  )
}
export function Distribution({ ctx, kind, data = ctx.rows }) {
  const time = kind === 'time'
  const groups = time ? pressure(data) : levels(data)
  return (
    <section className="panel distribution">
      <h2>
        {time ? 'Accuracy under time pressure' : 'Solve rate by difficulty'}{' '}
        <InfoTip>
          {time
            ? 'Accepted attempts divided by submissions in each quarter of a contest. Untimed records excluded.'
            : 'Percentage of distinct problems solved in each rating band. Each contest and practice are counted separately.'}
        </InfoTip>
      </h2>
      {groups.some((g) => g.rows.length) ? (
        groups.map((g) => (
          <button
            key={g.name}
            disabled={!g.rows.length}
            onClick={() =>
              ctx.show({
                kind: 'group',
                ids: g.rows.map((r) => r.id),
                name: g.name + (time ? ' · Contest attempts' : ' · Difficulty'),
              })
            }
          >
            <span className="spread">
              <strong>{g.name}</strong>
              <span>{g.rows.length ? g.value + '%' : '—'}</span>
            </span>
            <div className="track">
              <div
                style={{
                  width: g.value + '%',
                  background: time ? 'var(--accent)' : '#38bdf8',
                }}
              />
            </div>
            <small>
              {time
                ? g.rows.filter((x) => x.ok).length +
                  ' accepted · ' +
                  g.rows.length +
                  ' submissions'
                : g.solved +
                  ' of ' +
                  g.attempted +
                  ' solved · ' +
                  g.errors +
                  ' mistakes'}
            </small>
          </button>
        ))
      ) : (
        <Empty>
          {time
            ? 'Add contest minutes and duration to compare accuracy.'
            : undefined}
        </Empty>
      )}
    </section>
  )
}
export function Submissions({
  ctx,
  rows,
  title = 'Submission history',
  filter = -2,
  limit = 10,
}) {
  const [q, query] = useState('')
  const [status, set] = useState(filter)
  const data = rows
    .filter(
      (x) =>
        (status === -2 || x.type === status || (status === -3 && !x.ok)) &&
        [x.problem, x.topic, x.contest, x.notes, x.verdict]
          .join(' ')
          .toLowerCase()
          .includes(q.toLowerCase()),
    )
    .reverse()
  return (
    <section className="panel table submissions">
      <div className="spread">
        <h2>
          {title} <span className="subcount">{data.length}</span>
        </h2>
        <div className="tools">
          <label className="search">
            <Search size={16} />
            <input
              autoFocus={title === 'All submissions'}
              placeholder="Search history"
              value={q}
              onChange={(e) => query(e.target.value)}
            />
          </label>
          <Menu
            small
            label="Filter submissions"
            choices={[
              [-2, 'All results'],
              [-1, 'Accepted'],
              [-3, 'All mistakes'],
              ...types.map((t, i) => [i, t.name]),
            ]}
            value={status}
            onChange={set}
          />
        </div>
      </div>
      <div className="subrow grid labels">
        <span>Problem</span>
        <span>Verdict</span>
        <span>Classification</span>
        <span>Date</span>
        <span />
      </div>
      <Page
        key={q + status}
        data={data}
        limit={limit}
        render={(x) => (
          <button
            key={x.id}
            className="item subrow grid"
            onClick={() => ctx.show({ kind: 'edit', id: x.id })}
          >
            <span>
              {x.problem}
              <small>
                {x.topic} · {x.difficulty || 'Unrated'} ·{' '}
                {x.contest || 'Practice'}
              </small>
            </span>
            <span className={x.ok ? 'good' : 'bad'}>{x.verdict}</span>
            <span>{x.ok ? '—' : types[x.type].name}</span>
            <span>{fmt(x.day)}</span>
            <ChevronRight size={16} />
          </button>
        )}
      />
    </section>
  )
}
function Recurrence({ ctx }) {
  const rounds = contestStats(ctx.rows)
  const [index, set] = useState(0)
  if (rounds.length < 2) return null
  const visible = rounds.slice(index, index + 10).reverse()
  const cats = types
    .map((item, i) => {
      const match = rounds.map((r) => r.rows.filter((x) => x.type === i))
      return { ...item, i, total: match.filter((x) => x.length).length }
    })
    .filter((x) => x.total)
    .sort((x, y) => y.total - x.total)
  if (!cats.length) return null
  return (
    <section className="panel matrix">
      <div className="spread">
        <h2>
          Cross-contest patterns{' '}
          <InfoTip>
            Each colored cell counts unsuccessful submissions in one contest.
            Select it to review the attempts. The total counts affected contests
            across the full date range.
          </InfoTip>
        </h2>
        {rounds.length > 10 && (
          <div className="switches">
            <button
              aria-label="Earlier contests"
              disabled={index + 10 >= rounds.length}
              onClick={() => set(index + 10)}
            >
              <ChevronLeft />
            </button>
            <button
              aria-label="Later contests"
              disabled={index === 0}
              onClick={() => set(index - 10)}
            >
              <ChevronRight />
            </button>
          </div>
        )}
      </div>
      <div className="matrixscroll">
        <div
          style={{
            minWidth: 245 + visible.length * 56,
            display: 'grid',
            gridTemplateColumns:
              '157px repeat(' + visible.length + ',minmax(48px,1fr)) 68px',
          }}
        >
          <small>Category</small>
          {visible.map((r) => (
            <button
              key={r.name}
              title={r.name}
              onClick={() => ctx.show({ kind: 'round', name: r.name })}
            >
              <small>{fmt(r.day)}</small>
            </button>
          ))}
          <small>Total</small>
          {cats.map((c) => (
            <React.Fragment key={c.i}>
              <strong>{c.name}</strong>
              {visible.map((r) => {
                const a = r.rows.filter((x) => x.type === c.i)
                const name = c.name + ' · ' + r.name
                return (
                  <button
                    className="cell"
                    key={r.name}
                    style={{
                      '--tone': c.color,
                      '--amount': Math.min(60, 10 + a.length * 8) + '%',
                    }}
                    title={name + ' · ' + a.length + ' failed'}
                    aria-label={name + ' · ' + a.length + ' failed'}
                    disabled={!a.length}
                    onClick={() =>
                      ctx.show({ kind: 'group', name, ids: a.map((x) => x.id) })
                    }
                  >
                    {a.length || '·'}
                  </button>
                )
              })}
              <span>
                {c.total}/{rounds.length}
              </span>
            </React.Fragment>
          ))}
        </div>
      </div>
    </section>
  )
}

export function Mistakes({ ctx }) {
  const { rows, s } = ctx
  const pending = s.loss.filter((x) => x.type === 5)
  return (
    <>
      {pending.length > 0 && (
        <button
          className="notice"
          onClick={() => ctx.show({ kind: 'type', type: 5 })}
        >
          <AlertTriangle size={19} />
          {pending.length} failures need review. Add notes to uncover more
          patterns.
          <ArrowRight size={16} />
        </button>
      )}
      <Recurrence ctx={ctx} />
      <PatternTable ctx={ctx} all />
      <div className="halves">
        <Distribution ctx={ctx} />
        <section className="panel distribution">
          <h2>Most affected topics</h2>
          {group(s.loss, 'topic')
            .slice(0, 5)
            .map(([name, a]) => {
              const total = rows.filter((x) => x.topic === name)
              return (
                <button
                  key={name}
                  onClick={() =>
                    ctx.show({
                      kind: 'group',
                      name,
                      ids: total.map((x) => x.id),
                    })
                  }
                >
                  <span className="spread">
                    <strong>{name}</strong>
                    <span>{a.length} mistakes</span>
                  </span>
                  <div className="track">
                    <div
                      style={{ width: percent(a.length, total.length) + '%' }}
                    />
                  </div>
                  <small>
                    {percent(a.length, total.length)}% failed ·{' '}
                    {patterns(a)[0].name}
                  </small>
                </button>
              )
            })}
          {!s.failed && <Empty>No unsuccessful attempts.</Empty>}
        </section>
      </div>
      <Submissions ctx={ctx} rows={rows} filter={-3} />
    </>
  )
}
function SmallStats({ items }) {
  return (
    <section className="panel smallstats">
      {items.map(([title, value]) => (
        <div key={title}>
          <small>{title}</small>
          <strong>{value}</strong>
        </div>
      ))}
    </section>
  )
}
export function Contests({ ctx }) {
  const rows = ctx.rows.filter((r) => r.contest)
  const rounds = contestStats(rows)
  const sum = summary(rows)
  const [select, set] = useState(null)
  if (!rounds.length)
    return (
      <section className="panel">
        <Empty>No completed contests in this period.</Empty>
      </section>
    )
  const focus = rounds.find((x) => x.name === select) || rounds[0]
  return (
    <>
      <SmallStats
        items={[
          ['Completed contests', rounds.length],
          ['Problems solved', sum.solved + ' / ' + sum.attempted],
          ['Retries', sum.retries],
          ['Left unsolved', sum.abandoned],
        ]}
      />
      <div className="halves">
        <section className="panel consistency">
          <h2>
            Contest consistency{' '}
            <InfoTip>
              Percentage of attempted problems solved in each contest. Select a
              bar to inspect the round.
            </InfoTip>
          </h2>
          <div className="vertical">
            {rounds
              .slice(0, 40)
              .reverse()
              .map((r) => (
                <button
                  title={r.name}
                  key={r.name}
                  className={focus === r ? 'selected' : ''}
                  onClick={() => set(r.name)}
                >
                  <span
                    style={{
                      height: Math.max(2, percent(r.solved, r.attempted)) + '%',
                    }}
                  />
                </button>
              ))}
          </div>
          <div className="spread">
            <small>{fmt(rounds[Math.min(39, rounds.length - 1)].day)}</small>
            <small>{fmt(rounds[0].day)}</small>
          </div>
          <button
            className="roundfocus spread"
            onClick={() => ctx.show({ kind: 'round', name: focus.name })}
          >
            <span>
              {focus.name}
              <small>
                {focus.solved}/{focus.attempted} solved · {focus.errors}{' '}
                mistakes
              </small>
            </span>
            <ChevronRight size={18} />
          </button>
        </section>
        <Distribution ctx={ctx} kind="time" />
      </div>
      <section className="panel table">
        <div className="spread">
          <h2>Contest history</h2>
        </div>
        <div className="grid roundrow labels">
          <span>Contest</span>
          <span>Solved</span>
          <span>Retries</span>
          <span>Failed</span>
          <span>Unsolved</span>
          <span />
        </div>
        <Page
          data={rounds}
          render={(r) => (
            <button
              className="grid roundrow item"
              key={r.name}
              onClick={() => ctx.show({ kind: 'round', name: r.name })}
            >
              <span>
                {r.name}
                <small>{fmt(r.day, true)}</small>
              </span>
              <span>
                {r.solved} / {r.attempted}
              </span>
              <span>{r.retries}</span>
              <span>{r.errors}</span>
              <span>{r.abandoned}</span>
              <ChevronRight size={16} />
            </button>
          )}
        />
      </section>
    </>
  )
}
export function Practice({ ctx }) {
  const rows = ctx.rows.filter((x) => !x.contest)
  const todo = group(ctx.rows, 'problem').filter(
    ([, r]) => !r.some((x) => x.ok),
  )
  const s = stats(rows)
  return (
    <>
      <SmallStats
        items={[
          ['Practice submissions', rows.length],
          ['Problems solved', s.solved],
          ['Acceptance rate', rows.length ? s.acceptance + '%' : '—'],
          ['Avg. solve time', duration(s.time)],
        ]}
      />
      <div className="halves">
        <Distribution ctx={ctx} data={rows} />
        <section className="panel table queue">
          <div className="spread">
            <h2>
              Retry queue{' '}
              <InfoTip>
                Problems attempted in contests or practice without an accepted
                submission in this period.
              </InfoTip>
            </h2>
          </div>
          <Page
            data={todo}
            limit={4}
            render={([name, r]) => (
              <button
                key={name}
                className="spread item"
                onClick={() =>
                  ctx.show({ kind: 'group', name, ids: r.map((x) => x.id) })
                }
              >
                <span>
                  {name}
                  <small>
                    {r[0].topic} · {r[0].difficulty || 'Unrated'} · {r.length}{' '}
                    failed
                  </small>
                </span>
                <ChevronRight size={16} />
              </button>
            )}
          />
        </section>
      </div>
      <Submissions ctx={ctx} rows={rows} title="Practice submissions" />
    </>
  )
}
export function Report({ ctx }) {
  const { s, rows, start, end, profile, tasks, setTasks } = ctx
  const pats = patterns(rows).filter((p) => p.type !== 5 && p.problems > 1)
  const cards = insights(rows)
  const goals = [
    ...new Set([
      ...patterns(rows).map((p) => types[p.type].action),
      ...cards.map((c) => c.action),
    ]),
  ]
  const text = () => {
    const report = document.querySelector('.report')
    return [
      'CodeTrace · Diagnostic report',
      report.querySelector('.reporttop p').innerText,
      ...Array.from(report.querySelectorAll('.smallstats>div'), (d) =>
        d.innerText.replace('\n', '  '),
      ),
      ...Array.from(report.querySelectorAll('article'), (a) => a.innerText),
      report.querySelectorAll('.reportblock')[1].lastElementChild.innerText,
      'Improvement plan',
      ...goals.map((g) => (tasks[g] ? '[x] ' : '[ ] ') + g),
    ].join('\n\n')
  }
  return (
    <div className="report">
      <div className="spread reporttop">
        <div>
          <h2>Diagnostic report</h2>
          <p>
            {profile} · {fmt(start, true)} – {fmt(end, true)}
          </p>
        </div>
        <div className="tools">
          <button
            className="btn"
            onClick={() => save(text(), 'CodeTrace-report.txt', 'text/plain')}
          >
            <Download />
            Download
          </button>
          <button className="btn primary" onClick={() => window.print()}>
            <Printer />
            Print / PDF
          </button>
        </div>
      </div>
      <SmallStats
        items={[
          ['Contests', unique(rows, 'contest')],
          ['Submissions', rows.length],
          ['Problems solved', s.solved],
          ['Mistakes', s.failed],
        ]}
      />
      <section className="panel reportblock">
        <h2>
          <ChartNoAxesCombined />
          Performance findings
        </h2>
        {cards.map((c) => (
          <article key={c.title}>
            <h3>{c.title}</h3>
            <p>
              {c.body} {c.evidence}
            </p>
          </article>
        ))}
      </section>
      <section className="panel reportblock">
        <h2>
          <AlertTriangle />
          Recurring patterns
        </h2>
        {pats.length ? (
          pats.map((p) => (
            <article key={p.name}>
              <h3>
                {p.name} · {p.impact} impact
              </h3>
              <p>
                {p.rows.length} failures ({percent(p.rows.length, s.failed)}% of
                mistakes) on {p.problems} problems across {p.contests} contests.
                Most affected topics include{' '}
                {p.topics
                  .slice(0, 3)
                  .map(([t, a]) => t + ' (' + a.length + ')')
                  .join(', ')}
                .
              </p>
            </article>
          ))
        ) : (
          <p>No confirmed recurring patterns across distinct problems.</p>
        )}
        <p>
          {s.loss.filter((x) => x.type === 5).length} unclassified errors.
          Categories are based on notes, code comparisons, verdicts and manual
          review. Associations do not prove causation.
        </p>
      </section>
      {s.loss.some((x) => x.source) && (
        <section className="panel reportblock">
          <h2>
            <CodeXml />
            Submission evidence
          </h2>
          {s.loss
            .filter((x) => x.source)
            .slice(-10)
            .reverse()
            .map((x) => (
              <article key={x.id}>
                <h3>
                  {x.problem} · {x.pattern || types[x.type].name}
                </h3>
                <p>
                  {x.contest || 'Practice'} · {verdicts[x.verdict]}
                  {x.pairedWith
                    ? ' · Compared with accepted submission #' + x.pairedWith
                    : ''}
                </p>
                <p>{x.reason}</p>
                <p>
                  <b>In plain English</b> · {explainAttempt(x)}
                </p>
              </article>
            ))}
          <p>
            Shows up to 10 recent failed attempts with source code. Review the
            original and accepted code in Mistakes.
          </p>
        </section>
      )}
      <section className="panel reportblock">
        <h2>
          <Target />
          Improvement plan
        </h2>
        {goals.map((g) => (
          <label className="goal" key={g}>
            <input
              type="checkbox"
              checked={!!tasks[g]}
              onChange={() => setTasks({ ...tasks, [g]: !tasks[g] })}
            />
            <span>{g}</span>
          </label>
        ))}
      </section>
    </div>
  )
}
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
            items={[
              ['Solved', s.solved + '/' + s.attempted],
              ['Retries', s.retries],
              ['Failed', s.errors],
              ['Unsolved', s.abandoned],
            ]}
          />
          <h3>Solve order</h3>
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
            items={[
              ['Submissions', rows.length],
              ['Problems', unique(rows, 'problem')],
              ['Contests', unique(rows, 'contest')],
              ['Topics', unique(rows, 'topic')],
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
    source,
    fixed: row.pairedWith && fixed === row.fixed ? '' : fixed,
    override: override === '' ? null : Number(override),
  }
  const current = classify({ ...row, ...updates, fixed })
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        ctx.update(id, updates)
        close()
      }}
    >
      <div>
        <h3>{row.problem}</h3>
        <p>
          {row.contest || 'Practice'} · {fmt(row.day, true)} ·{' '}
          {row.tags?.length ? row.tags.join(', ') : row.topic} ·{' '}
          {row.difficulty || 'Unrated'} {row.language && ' · ' + row.language}
        </p>
      </div>
      <section className="panel guidance">
        <h3 className={row.ok ? 'good' : 'bad'}>{verdicts[row.verdict]}</h3>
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
            {explainAttempt({ ...row, ...updates, source, fixed, ...current })}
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
      <label>
        Review notes
        <textarea
          rows="4"
          value={notes}
          placeholder="Describe the failing test or fix, e.g. integer overflow in the sum"
          onChange={(e) => setNotes(e.target.value)}
        />
      </label>
      {!row.ok && (
        <details open={!!row.source} className="codecompare">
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
            Corrected code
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
            <option value="">Automatic from notes, code or verdict</option>
            {types.map((t, i) => (
              <option key={i} value={i}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <button className="btn primary">Save review</button>
    </form>
  )
}
