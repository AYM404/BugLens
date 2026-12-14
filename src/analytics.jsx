import { strategyInsight } from './strategy.js'
import React from 'react'
import { classify, tagsOf, types, day, fmt } from './data'
export const group = (a, key) =>
  Object.entries(
    Object.groupBy(a, typeof key === 'function' ? key : (x) => x[key]),
  ).sort((a, b) => b[1].length - a[1].length)
export function byTag(rows) {
  const groups = new Map()
  for (const row of rows)
    for (const tag of tagsOf(row)) {
      if (!groups.has(tag)) groups.set(tag, [])
      groups.get(tag).push(row)
    }
  return [...groups].sort((a, b) => b[1].length - a[1].length)
}
export const unique = (a, k) => new Set(a.map((x) => x[k]).filter(Boolean)).size
export const percent = (a, b) => (b ? Math.round((a / b) * 100) : 0)
export const avg = (a) =>
  a.length ? a.reduce((x, y) => x + y, 0) / a.length : null
export const rate = (a) => percent(a.filter((x) => x.ok).length, a.length)
export const stamp = (x) => x.contest + '\0' + x.problem
export const duration = (m) => (m == null ? '—' : Math.round(m) + 'm')
export function prepare(data) {
  const rows = data
    .map((x) => ({
      ...x,
      ok: x.verdict === 'AC',
      day: day(x.date),
    }))
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) || (a.minute ?? 0) - (b.minute ?? 0),
    )
  // Link a failed attempt only to the next accepted version of this problem.
  // Keep the links in memory so saved history never duplicates source files.
  const nextAccepted = new Map()
  for (let i = rows.length - 1; i >= 0; i--) {
    const x = rows[i]
    const key = JSON.stringify([
      x.contestId || x.contest,
      x.problemId || x.problem,
      x.language || '',
    ])
    if (x.ok) nextAccepted.set(key, x)
    else if (x.source && !x.fixed) {
      const ac = nextAccepted.get(key)
      if (ac?.source) {
        x.fixed = ac.source
        x.pairedWith = ac.submissionId || ac.id
      }
    }
    Object.assign(x, classify(x))
  }
  const last = new Map()
  for (const x of rows) {
    if (!x.ok || !x.contest || x.minute == null) continue
    if (x.elapsed == null) {
      x.elapsed = Math.max(0, x.minute - (last.get(x.contest) || 0))
      x.estimated = true
    }
    last.set(x.contest, x.minute)
  }
  return rows
}
export function stats(a) {
  const wins = a.filter((x) => x.ok),
    loss = a.filter((x) => !x.ok)
  const times = wins.filter((x) => x.elapsed != null).map((x) => x.elapsed)
  return {
    wins,
    loss,
    solved: unique(wins, 'problem'),
    count: wins.length,
    failed: loss.length,
    acceptance: a.length ? +((wins.length / a.length) * 100).toFixed(1) : null,
    time: avg(times),
    timed: times.length,
    estimated: wins.filter((x) => x.estimated).length,
  }
}
export function bins(rows, start, end, size) {
  const n = Math.ceil((end - start + 1) / size)
  return Array.from({ length: n }, (_, i) => {
    const last = end - (n - 1 - i) * size,
      first = Math.max(start, last - size + 1)
    const a = rows.filter((x) => x.day >= first && x.day <= last)
    return { ...stats(a), first, last, rows: a, label: fmt(first) }
  })
}
export function summary(a) {
  const problems = group(a, stamp).map(([, r]) => ({
    first: r[0],
    rows: r,
    ac: r.find((x) => x.ok),
  }))
  const solved = problems.filter((p) => p.ac)
  return {
    problems,
    solved: solved.length,
    attempted: problems.length,
    abandoned: problems.length - solved.length,
    retries: a.length - problems.length,
    errors: a.filter((x) => !x.ok).length,
  }
}
export const contestStats = (a) =>
  group(
    a.filter((x) => x.contest),
    'contest',
  )
    .map(([name, rows]) => ({ name, rows, ...summary(rows), day: rows[0].day }))
    .sort((x, y) => y.day - x.day)
export const IMPACT = { highProblems: 15, highContests: 7, mediumProblems: 3 }
export function confidence(n) {
  return n < 5 ? 'Low sample (n=' + n + ')' : 'n=' + n
}
export function Sample({ n }) {
  return n < 5 ? <small className="low-sample">{confidence(n)}</small> : null
}
export function patterns(a) {
  const errors = a.filter((x) => !x.ok)
  return group(errors, 'pattern').map(([name, rows]) => {
    const problems = unique(rows, 'problem')
    const contests = unique(rows, 'contest')
    const topics = byTag(rows)
    const type = rows[0].type
    const impact =
      type === 5
        ? 'Unknown'
        : problems >= IMPACT.highProblems || contests >= IMPACT.highContests
          ? 'High'
          : problems >= IMPACT.mediumProblems
            ? 'Medium'
            : 'Low'
    return { name, rows, type, problems, contests, topics, impact }
  })
}
export function pressure(a) {
  const timed = a.filter((x) => x.contest && x.duration && x.minute != null)
  return [
    'First quarter',
    'Second quarter',
    'Third quarter',
    'Final quarter',
  ].map((name, i) => {
    const rows = timed.filter(
      (x) => Math.min(3, Math.floor((x.minute / x.duration) * 4)) === i,
    )
    return { name, rows, value: rate(rows) }
  })
}
export function levels(a) {
  const labels = ['Under 1200', '1200–1599', '1600–1999', '2000+', 'Unrated']
  return labels
    .map((name, i) => {
      const rows = a.filter(
        (x) =>
          (!x.difficulty
            ? 4
            : x.difficulty < 1200
              ? 0
              : x.difficulty < 1600
                ? 1
                : x.difficulty < 2000
                  ? 2
                  : 3) === i,
      )
      const { attempted, solved, errors } = summary(rows)
      return {
        name,
        rows,
        value: percent(solved, attempted),
        attempted,
        solved,
        errors,
      }
    })
    .filter((b) => b.rows.length)
}
export function insights(a) {
  const out = []
  if (a.length < 3) return out
  const bands = levels(a).filter(
    (b) => b.name !== 'Unrated' && b.attempted >= 3,
  )
  const pairs = bands
    .map((b) => {
      const q = pressure(b.rows)
      return {
        band: b.name,
        early: q.slice(0, 3).flatMap((q) => q.rows),
        late: q[3].rows,
      }
    })
    .filter((p) => Math.min(p.early.length, p.late.length) >= 3)
    .sort(
      (x, y) => y.early.length + y.late.length - x.early.length - x.late.length,
    )
  if (pairs.length) {
    const { band, early, late } = pairs[0]
    out.push({
      title: 'Timing within ' + band,
      n: early.length + late.length,
      smallest: Math.min(early.length, late.length),
      body: (
        <>
          Acceptance was <b>{rate(early)}%</b> in the first three quarters and{' '}
          <b>{rate(late)}%</b> in the final quarter for this rating band. Timing
          alone cannot explain the difference.
        </>
      ),
      evidence:
        'Earlier ' +
        rate(early) +
        '% ' +
        confidence(early.length) +
        ' · final ' +
        rate(late) +
        '% ' +
        confidence(late.length),
      action:
        'In the next 3 contests, record when you start each problem and check your final submission.',
      page: 2,
    })
  }
  const p = patterns(a).find(
    (x) => x.type !== 5 && x.problems > 1 && x.rows.length >= 3,
  )
  if (p) {
    const [topic, rows] = p.topics[0]
    out.push({
      title: p.name,
      n: p.rows.length,
      body: (
        <>
          This pattern appears on <b>{p.problems} problems</b>{' '}
          {p.contests ? 'across ' + p.contests + ' contests' : ''}
          {p.rows.some((x) => !x.contest)
            ? p.contests
              ? ' and practice'
              : 'in practice'
            : ''}
          . {rows.length} of {p.rows.length} cases involve {topic}.
        </>
      ),
      evidence:
        p.topics.length +
        (p.topics.length === 1 ? ' topic · ' : ' topics · ') +
        p.rows.length +
        ' unsuccessful submissions',
      action: types[p.type].action,
      page: 1,
    })
  }
  if (bands.length > 1) {
    const b = bands.sort((a, b) => a.value - b.value)[0]
    out.push({
      title: 'Difficulty gap',
      n: b.attempted,
      body: (
        <>
          Your lowest solve rate is <b>{b.value}%</b> in the {b.name} rating
          band, with {b.solved} of {b.attempted} problems solved.
        </>
      ),
      evidence:
        b.errors +
        (b.errors === 1 ? ' mistake in ' : ' mistakes in ') +
        b.rows.length +
        (b.rows.length === 1 ? ' attempt' : ' attempts'),
      action:
        'Practice 3 problems in this band. Start with any unsolved attempts and write down the missing idea before retrying.',
      page: 1,
    })
  }
  const rounds = contestStats(a)
  const strategyCard = strategyInsight(rounds)
  if (strategyCard) out.push(strategyCard)
  if (rounds.length >= 6) {
    const values = rounds.map((r) => percent(r.solved, r.attempted))
    const split = Math.floor(values.length / 2)
    const before = Math.round(avg(values.slice(split))),
      after = Math.round(avg(values.slice(0, split)))
    out.push({
      title: 'Contest consistency',
      n: rounds.length,
      smallest: split,
      body: (
        <>
          Average solve rate moved from <b>{before}%</b> in the earlier rounds
          to <b>{after}%</b> in the{' '}
          {split === 1 ? 'latest round' : 'latest ' + split + ' rounds'}.
        </>
      ),
      evidence:
        'Earlier ' +
        confidence(rounds.length - split) +
        ' · recent ' +
        confidence(split) +
        '. Solve rates range from ' +
        Math.min(...values) +
        '% to ' +
        Math.max(...values) +
        '% over ' +
        rounds.length +
        ' rounds.',
      action:
        'Track your solve rate across 3 more contests and review the first failed problem after each round.',
      page: 2,
    })
  }
  if (rounds.length >= 3) {
    const entries = rounds.map((r) =>
      r.problems.sort((a, b) => a.first.date.localeCompare(b.first.date)),
    )
    const first = entries.map((ps) => ps[0]),
      later = entries.flatMap((ps) => ps.slice(1))
    const firstSolve = percent(first.filter((p) => p.ac).length, first.length)
    const laterSolve = percent(later.filter((p) => p.ac).length, later.length)
    if (later.length >= 3)
      out.push({
        title: 'Problem order',
        n: first.length + later.length,
        smallest: Math.min(first.length, later.length),
        body: (
          <>
            You solved <b>{firstSolve}%</b> of the problems you tried first and{' '}
            <b>{laterSolve}%</b> of the ones you tried later.
          </>
        ),
        evidence:
          confidence(first.length) +
          ' opening problems · ' +
          confidence(later.length) +
          ' later problems. Difficulty may also affect this gap.',
        action:
          'In your next 3 contests, scan all problems first. Choose an opener and set a time limit for switching problems.',
        page: 2,
      })
  }
  if (!out.length && a.every((x) => x.ok))
    out.push({
      title: 'Clean submission history',
      n: a.length,
      body: (
        <>
          All <b>{a.length} submissions</b> in this period were accepted. Try a
          higher rating band to test your consistency.
        </>
      ),
      evidence: 'No failed submissions in this range.',
      action:
        'Attempt 3 harder problems and track how many pass on the first submission.',
      page: 3,
    })
  return out
}
