import { test } from 'node:test'
import assert from 'node:assert/strict'
import { confidence, insights, prepare, patterns } from '../src/analytics.jsx'
const batch = (n, minute, difficulty = 1300) =>
  Array.from({ length: n }, (_, i) => ({
    date: '2025-01-01',
    minute,
    duration: 100,
    problem: 'A' + i,
    contest: 'C',
    verdict: minute > 75 ? 'WA' : 'AC',
    difficulty,
  }))
test('sample gates and within-band timing comparisons', () => {
  assert.match(confidence(4), /Low sample/)
  assert.equal(confidence(5), 'n=5')
  assert.deepEqual(insights(prepare(batch(2, 10))), [])
  const timing = (d, n = 3) =>
    insights(prepare([...batch(3, 10), ...batch(n, 90, d)])).find((c) =>
      c.title.startsWith('Timing'),
    )
  assert.equal(timing(1800), undefined)
  assert.equal(timing(1300, 2), undefined)
  assert.equal(timing(1300).n, 6)
  assert.equal(timing(1300).smallest, 3)
  assert.match(timing(1300).evidence, /Low sample/)
  assert.ok(
    insights(prepare(batch(4, 10))).every((c) => c.n >= 3 && c.evidence),
  )
})
test('absolute impact boundaries', () => {
  for (const [n, impact] of [
    [2, 'Low'],
    [3, 'Medium'],
    [15, 'High'],
  ])
    assert.equal(
      patterns(
        prepare(batch(n, 90).map((x) => ({ ...x, notes: 'boundary' }))),
      )[0].impact,
      impact,
    )
})
