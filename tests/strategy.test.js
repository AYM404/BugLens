import { test } from 'node:test'
import assert from 'node:assert/strict'
import { prepare, contestStats } from '../src/analytics.jsx'
import { strategy, strategyInsight, practiceIndex } from '../src/strategy.js'
test('upsolve IDs, revisit status and retry estimates', () => {
  const base = {
    date: '2025-01-01',
    contest: 'C',
    duration: 120,
    minute: 10,
    verdict: 'WA',
  }
  const rows = prepare(
    ['A', 'B', 'C', 'D'].flatMap((problem) => [
      { ...base, problem, problemId: problem },
      {
        ...base,
        date: '2025-01-04',
        contest: problem === 'B' ? 'C' : '',
        problem,
        problemId: problem === 'C' ? 'other' : problem,
        verdict: problem === 'D' ? 'WA' : 'AC',
      },
    ]),
  )
  const rounds = contestStats(rows),
    s = strategy(rounds[0], rows)
  assert.deepEqual(
    s.items.map((x) => x.upsolve),
    [
      'Upsolved in 3 days',
      'Contest AC',
      'Never revisited',
      'Revisited, unsolved',
    ],
  )
  assert.deepEqual(strategy(rounds[0], practiceIndex(rows)), s)
  assert.equal(s.penalty, 20)
  assert.equal(strategyInsight(rounds), null)
})
test('strategy comparison requires three timed solves', () => {
  const rounds = contestStats(
    prepare(
      [50, 20, 10].map((elapsed, i) => ({
        problem: String(i),
        difficulty: 1500 - i * 100,
        minute: 10 + i * 30,
        elapsed,
        date: '2025-01-01',
        contest: 'R',
        duration: 100,
        verdict: 'AC',
      })),
    ),
  )
  assert.deepEqual(strategy(rounds[0], []).difficulty, ['2', '1', '0'])
  assert.equal(strategyInsight(rounds).n, 3)
})
