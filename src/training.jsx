import React, { useState } from 'react'
import { api, directApi } from './codeforces'
import { levels, byTag, group, confidence } from './analytics'
import { types, today, fmt } from './data'
export function training(rows) {
  const top = group(
    rows.filter((x) => !x.ok && x.type !== 5),
    'type',
  )[0]
  const band = levels(rows)
    .filter((b) => b.name !== 'Unrated' && b.attempted >= 3)
    .sort((a, b) => a.value - b.value)[0]
  const focus = top?.[1] ?? rows.filter((x) => !x.ok)
  const tags = byTag(focus)
    .map(([t]) => t.toLowerCase())
    .filter((t) => t !== 'untagged')
    .slice(0, 3)
  const solved = [
    ...new Map(
      rows
        .filter((r) => r.ok && r.difficulty)
        .map((r) => [r.problemId || r.problem, r.difficulty]),
    ).values(),
  ].sort((a, b) => a - b)
  const target = solved.length
    ? solved[Math.floor((solved.length - 1) / 2)] + 100
    : null
  const cause = top
    ? types[top[0]].name
    : focus.length
      ? 'Unclassified failures'
      : 'No failures'
  const weekly = [
    'Days 1–2 · Review 3 attempts — ' + cause,
    'Days 3–5 · Solve 3 problems ' +
      (band ? 'in ' + band.name : 'at a familiar difficulty'),
    'Days 6–7 · Retry 2 problems and write one note per retry.',
  ]
  return { cause, band, tags, target, weekly, n: focus.length }
}
export function recommend(plan, history, items) {
  const seen = new Set(history.flatMap((x) => [x.problemId, x.problem]))
  if (!plan.target) return []
  return items
    .filter(
      (p) =>
        Number.isInteger(p.contestId) &&
        typeof p.index === 'string' &&
        /^[A-Za-z0-9]+$/.test(p.index) &&
        p.rating >= plan.target &&
        p.rating <= plan.target + 200 &&
        !seen.has(String(p.contestId) + p.index) &&
        !seen.has(p.name) &&
        !seen.has(p.contestId + p.index + ' · ' + p.name) &&
        p.tags.some((t) => plan.tags.includes(t.toLowerCase())),
    )
    .sort((a, b) => a.rating - b.rating)
    .slice(0, 5)
}
export function revisits(history, now = today()) {
  return group(history, (x) => x.problemId || x.problem)
    .filter(([, rs]) => !rs.some((x) => x.ok))
    .map(([, rs]) => {
      const first = rs[0],
        last = rs.at(-1)
      const offset = [3, 7, 21].find((d) => first.day + d > last.day)
      const due = first.day + offset
      return { name: first.problem, due, overdue: due <= now }
    })
    .filter((x) => Number.isFinite(x.due))
    .sort((a, b) => a.due - b.due)
}
const key = 'codetrace:catalog'
export function catalog(storage) {
  try {
    const x = JSON.parse((storage || localStorage).getItem(key))
    if (
      Array.isArray(x?.items) &&
      x.items.every(
        (p) =>
          p &&
          Array.isArray(p.tags) &&
          p.tags.every((t) => typeof t === 'string') &&
          typeof p.name === 'string',
      )
    )
      return x
  } catch {}
  return { items: [] }
}
export function NextUp({ plan, history }) {
  const [list, set] = useState(() => catalog()),
    [busy, wait] = useState(false),
    [message, tell] = useState('')
  const picks = recommend(plan, history, list.items),
    queue = revisits(history)
  async function load() {
    wait(true)
    tell('')
    try {
      const direct = directApi()
      const result = await api(
        direct ? 'problemset.problems' : '/api/problems',
        new AbortController().signal,
        direct,
      )
      const items = direct
        ? result.problems
            .filter((p) => p.rating && p.contestId)
            .map(({ contestId, index, rating, name, tags }) => ({
              contestId,
              index,
              rating,
              name,
              tags,
            }))
        : result
      if (!Array.isArray(items) || !items.length) throw Error()
      const record = { items, time: Date.now() }
      set(record)
      try {
        localStorage.setItem(key, JSON.stringify(record))
      } catch {
        tell(
          'Catalog available this session only. Browser storage is unavailable.',
        )
      }
    } catch {
      tell('Catalog unavailable. Your saved practice plan still works.')
    } finally {
      wait(false)
    }
  }
  return (
    <section className="panel strategy">
      <h2>Next up</h2>
      <p className={plan.n < 5 ? 'limited' : ''}>
        {plan.cause} · {confidence(plan.n)}{' '}
        {plan.band &&
          ' · Weakest band ' +
            plan.band.name +
            ' (' +
            confidence(plan.band.attempted) +
            ')'}
      </p>
      <p>
        {plan.target && plan.tags.length
          ? 'Target ' +
            plan.target +
            '–' +
            (plan.target + 200) +
            ' · ' +
            plan.tags.join(', ')
          : 'Add a rated solve and tagged failures to match problems.'}
      </p>
      {picks.map((p) => (
        <a
          className="round-link"
          key={p.contestId + p.index}
          href={
            'https://codeforces.com/problemset/problem/' +
            p.contestId +
            '/' +
            p.index
          }
          target="_blank"
          rel="noreferrer"
        >
          {p.name} · {p.rating} ↗
        </a>
      ))}
      {list.time && (
        <small>
          Catalog saved {new Date(list.time).toLocaleDateString()}
          {!picks.length && ' · No matching new problems'}
        </small>
      )}
      {location.protocol === 'file:' ? (
        <small>Use the local server to refresh Codeforces problems.</small>
      ) : (
        <button className="btn" disabled={busy} onClick={load}>
          {busy
            ? 'Loading…'
            : list.time
              ? 'Refresh catalog'
              : 'Load public problems'}
        </button>
      )}
      <p role="status">{message}</p>
      <h3>Retry schedule · days 3, 7 and 21</h3>
      {queue.slice(0, 5).map((x, i) => (
        <div key={i} className="round-link">
          {x.name} · {x.overdue ? 'Due now' : fmt(x.due, true)}
        </div>
      ))}
      {!queue.length && <p>No outstanding retries.</p>}
    </section>
  )
}
