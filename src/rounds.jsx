import { SpotlightCard } from './overview'
import { strategy } from './strategy.js'
import React from 'react'
import { group, percent, avg, Sample } from './analytics'
import { types, fmt } from './data'

export function describeRound(r) {
  const meta = r.rows.find((x) => x.newRating != null) ?? r.rows[0]
  const delta =
    meta.oldRating != null && meta.newRating != null
      ? meta.newRating - meta.oldRating
      : null
  const dominant = group(
    r.rows.filter((x) => !x.ok),
    'type',
  )[0]?.[0]
  const solved = r.problems.filter((p) => p.ac)
  const wrong = solved.reduce((n, p) => n + p.rows.indexOf(p.ac), 0)
  const rated = solved.map((p) => p.first.difficulty).filter(Boolean)
  return {
    ...r,
    delta,
    rank: meta.rank,
    rating: meta.newRating,
    old: meta.oldRating,
    dominant: types[dominant],
    wrong,
    level: rated.length >= 3 ? Math.round(avg(rated)) : null,
    ratedCount: rated.length,
  }
}
export function worst(rounds) {
  return rounds
    .filter((r) => r.errors)
    .sort(
      (a, b) =>
        percent(a.solved, a.attempted) - percent(b.solved, b.attempted) ||
        b.errors - a.errors,
    )
    .slice(0, 3)
}
export function RatingTimeline({ rounds, ctx }) {
  const data = rounds.map(describeRound)
  const rated = data.filter((r) => r.rating != null).reverse()
  const min = Math.min(...rated.map((r) => r.rating)),
    max = Math.max(...rated.map((r) => r.rating))
  const points = rated.map((r, i) => ({
    x: rated.length === 1 ? 50 : 5 + (90 * i) / (rated.length - 1),
    y: max === min ? 50 : 85 - (70 * (r.rating - min)) / (max - min),
    r,
  }))
  const open = (r) => ctx.show({ kind: 'round', name: r.name })
  return (
    <SpotlightCard className="ratings">
      <div className="spread">
        <h2>Rating timeline</h2>
        <small>{rated.length} rated rounds</small>
      </div>
      {!rated.length ? (
        <p>
          No rating changes available. Import a rated handle or include
          rating_after.
        </p>
      ) : (
        <>
          <p>
            Latest rating <b>{rated.at(-1).rating}</b> · Marker color shows the
            most frequent failure category.
          </p>
          <div className="rating-scroll">
            <div
              className="rating-plot"
              style={{ minWidth: points.length * 42 }}
            >
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <polyline
                  points={points.map((p) => p.x + ',' + p.y).join(' ')}
                  stroke="var(--accent)"
                  strokeWidth="2"
                  vectorEffect="non-scaling-stroke"
                  fill="none"
                />
              </svg>
              {points.map(({ r, x, y }) => (
                <button
                  key={r.name}
                  aria-label={
                    r.name +
                    ' · rating ' +
                    r.rating +
                    ' · ' +
                    (r.dominant?.name || 'No failures')
                  }
                  style={{
                    left: x + '%',
                    top: y + '%',
                    color: r.dominant
                      ? 'var(--cause-' + types.indexOf(r.dominant) + ')'
                      : 'var(--success)',
                  }}
                  title={
                    r.name +
                    ' · ' +
                    r.rating +
                    ' · ' +
                    (r.dominant?.name || 'No failures')
                  }
                  onClick={() => open(r)}
                >
                  <i />
                  <small>{r.rating}</small>
                </button>
              ))}
            </div>
          </div>
          <div className="spread">
            <small>{fmt(rated[0].day, true)}</small>
            <small>{fmt(rated.at(-1).day, true)}</small>
          </div>
        </>
      )}
      {worst(data).length > 0 && (
        <>
          <h3>Lowest solve rates</h3>
          <p>
            Among rounds with failures, ordered by solve rate and then failed
            attempts.
          </p>
          {worst(data).map((r) => (
            <button key={r.name} className="round-link" onClick={() => open(r)}>
              {r.name}
              <small>
                {r.solved}/{r.attempted} solved · {r.errors} failed ·{' '}
                {r.dominant.name}
                <Sample n={r.rows.length} />
              </small>
            </button>
          ))}
        </>
      )}
    </SpotlightCard>
  )
}
export function RoundFacts({ round }) {
  const r = describeRound(round)
  return (
    <div className="round-facts">
      <span>
        {r.delta == null
          ? 'No rating change available'
          : r.old +
            ' → ' +
            r.rating +
            ' (' +
            (r.delta > 0 ? '+' : '') +
            r.delta +
            ')'}{' '}
        · Rank {r.rank ?? '—'}
      </span>
      <span>
        {r.wrong} wrong before acceptance · {r.dominant?.name ?? 'No failures'}
      </span>
      {r.level != null && r.old > 0 && (
        <span>
          Estimated solve level {r.level} vs starting rating {r.old} · mean
          difficulty of {r.ratedCount} solved problems
          <Sample n={r.ratedCount} />
        </span>
      )}
    </div>
  )
}
export function Strategy({ round, history }) {
  const plan = strategy(round, history)
  return (
    <SpotlightCard className="strategy">
      <h2>Strategy &amp; upsolves</h2>
      <p>{round.name}</p>
      <p>
        Estimated retry penalty {plan.penalty} min at 20 min per failure before
        the first acceptance. This is a scenario, not a judge score.
      </p>
      {plan.order.length > 0 && <p>Solve order · {plan.order.join(' → ')}</p>}
      {plan.difficulty.length > 0 && (
        <p>By difficulty · {plan.difficulty.join(' → ')}</p>
      )}
      {plan.items.map((x) => (
        <div className="round-link" key={x.problem}>
          <strong>{x.problem}</strong> · {x.upsolve}
          <small>
            First submission{' '}
            {x.first == null ? 'unknown' : Math.round(x.first) + 'm'}{' '}
            {x.upsolve === 'Contest AC' &&
              ' · ' +
                x.wrong +
                ' wrong before AC · ' +
                x.penalty +
                'm estimated penalty'}{' '}
            {x.share != null &&
              ' · ' +
                x.share +
                '% of round ' +
                (x.estimated ? '(estimated)' : '(recorded)')}
          </small>
        </div>
      ))}
      <small>
        Only recorded attempts count. Follow-up includes all saved practice.
      </small>
    </SpotlightCard>
  )
}
