import React, { useState } from 'react'
import { DNA } from './dna'
import { NextUp, training } from './training'
import { strategy, practiceIndex } from './strategy.js'
import { Strategy, RatingTimeline, RoundFacts } from './rounds'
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
  Printer,
  Target,
  ChartNoAxesCombined,
  Download,
  AlertTriangle,
} from 'lucide-react'
import { fmt, types, verdicts, evidence, tagsOf } from './data'
import {
  group,
  byTag,
  Sample,
  confidence,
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
import { InfoTip, Menu, Breakdown } from './charts'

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
          No pattern repeats across multiple problems in this period.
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
              <Sample n={p.rows.length} />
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
              <span>
                {g.rows.length ? g.value + '%' : '—'}
                <Sample n={time ? g.rows.length : g.attempted} />
              </span>
            </span>
            <div className="track">
              <div
                style={{
                  width: g.value + '%',
                  background: time ? 'var(--accent)' : 'var(--time)',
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
        [x.problem, ...tagsOf(x), x.contest, x.notes, x.verdict]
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
              aria-label="Search history"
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
                {tagsOf(x).join(', ')} · {x.difficulty || 'Unrated'} ·{' '}
                {x.contest || 'Practice'}
              </small>
              {!x.ok && (
                <small>
                  {x.notes || x.source ? 'Edit review' : 'Add notes or code'}
                </small>
              )}
            </span>
            <span title={x.reason} className={x.ok ? 'good' : 'bad'}>
              {evidence(x)}
            </span>
            <span>
              {x.ok ? (
                '—'
              ) : (
                <>
                  {types[x.type].name}
                  <small className="certainty" title={x.reason}>
                    {x.confidence} confidence
                  </small>
                </>
              )}
            </span>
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
          <small>Contests</small>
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
  const latest = s.loss.findLast((x) => x.failedTest)
  const pending = s.loss.filter((x) => x.type === 5)
  return (
    <>
      {pending.length > 0 && (
        <button
          className="notice"
          onClick={() => ctx.show({ kind: 'type', type: 5 })}
        >
          <AlertTriangle size={19} />
          {pending.length}{' '}
          {pending.length === 1 ? 'failure needs' : 'failures need'} review. Add
          notes to classify them.
          <ArrowRight size={16} />
        </button>
      )}
      {latest && (
        <button
          className="panel recent"
          onClick={() => ctx.show({ kind: 'edit', id: latest.id })}
        >
          <small>Latest test evidence</small>
          <strong>{evidence(latest)}</strong>
          <span>{latest.problem}</span>
          <small className="certainty">{latest.confidence} confidence</small>
          <ChevronRight size={16} />
        </button>
      )}
      <div className="columns forensic">
        <PatternTable ctx={ctx} all />
        <Breakdown
          ctx={ctx}
          detail
          open={(type) => ctx.show({ kind: 'type', type })}
        />
      </div>
      <Recurrence ctx={ctx} />
      <div className="halves">
        <Distribution ctx={ctx} />
        <section className="panel distribution">
          <h2>Most affected topics</h2>
          {byTag(s.loss)
            .slice(0, 5)
            .map(([name, a]) => {
              const total = rows.filter((x) => tagsOf(x).includes(name))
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
                    <span>
                      {a.length} mistakes
                      <Sample n={total.length} />
                    </span>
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
export function SmallStats({ items, n }) {
  return (
    <section className="panel smallstats">
      {items.map(([title, value, sample = n]) => (
        <div key={title}>
          <small>{title}</small>
          <strong>{value}</strong>
          <Sample n={sample} />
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
        n={rows.length}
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
                  aria-pressed={focus === r}
                  title={
                    r.name + ' · ' + r.solved + '/' + r.attempted + ' solved'
                  }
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
      <Strategy round={focus} history={ctx.history} />
      <RatingTimeline rounds={rounds} ctx={ctx} />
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
                <Sample n={r.rows.length} />
                <small>{fmt(r.day, true)}</small>
                <RoundFacts round={r} />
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
        n={rows.length}
        items={[
          ['Practice submissions', rows.length],
          ['Problems solved', s.solved],
          ['Acceptance rate', rows.length ? s.acceptance + '%' : '—'],
          ['Avg. solve time', duration(s.time), s.timed],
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
  const plan = training(rows)
  const practice = practiceIndex(ctx.history)
  const goals = [
    ...new Set([
      ...plan.weekly,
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
          <DNA ctx={ctx} cards={cards} />
        </div>
      </div>
      <SmallStats
        n={rows.length}
        items={[
          ['Contests', unique(rows, 'contest')],
          ['Submissions', rows.length],
          ['Problems solved', s.solved],
          ['Mistakes', s.failed],
          [
            'Upsolved',
            contestStats(rows).reduce(
              (n, r) =>
                n +
                strategy(r, practice).items.filter((x) => x.solvedLater).length,
              0,
            ),
          ],
        ]}
      />
      <section className="panel reportblock">
        <h2>
          <ChartNoAxesCombined />
          Performance findings
        </h2>
        {!cards.length && (
          <p>More comparable attempts are needed before drawing conclusions.</p>
        )}
        {cards.map((c) => (
          <article
            key={c.title}
            className={(c.smallest ?? c.n) < 5 ? 'limited' : ''}
          >
            <h3>{c.title}</h3>
            <p>
              {c.body} {c.evidence} · {confidence(c.n)}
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
            <article
              key={p.name}
              className={p.rows.length < 5 ? 'limited' : ''}
            >
              <h3>
                {p.name} · {p.impact} impact
                <Sample n={p.rows.length} />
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
          Categories are based on notes, code comparisons, test clues, verdicts
          and manual review. Associations do not prove causation.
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
          Weekly improvement plan{' '}
          <small className="planprogress">
            {goals.filter((g) => tasks[g]).length} / {goals.length} complete
          </small>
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
      <NextUp plan={plan} history={ctx.history} />
    </div>
  )
}
export { Detail, Edit } from './details'
