import { test } from 'node:test'
import assert from 'node:assert/strict'
import { training, recommend, revisits, catalog } from '../src/training.jsx'
import { prepare } from '../src/analytics.jsx'
test('weak topics, catalog validation and unattempted recommendations', () => {
  const h = prepare(
    ['AC', 'WA', 'WA', 'WA'].map((verdict, i) => ({
      date: '2025-01-01',
      problem: 'P' + i,
      problemId: '1' + i,
      topic: 'Math',
      difficulty: 1300,
      verdict,
      notes: 'boundary',
    })),
  )
  const plan = training(h)
  assert.equal(plan.target, 1400)
  assert.equal(plan.weekly.length, 3)
  assert.equal(plan.band.name, '1200–1599')
  const pool = Array.from({ length: 10 }, (_, i) => ({
    contestId: 1,
    index: String(i),
    rating: 1400,
    tags: ['math'],
    name: 'N' + i,
  }))
  assert.deepEqual(
    recommend(plan, h, pool).map((p) => p.index),
    ['4', '5', '6', '7', '8'],
  )
  assert.deepEqual(catalog({ getItem: () => '{' }).items, [])
  assert.equal(
    catalog({ getItem: () => JSON.stringify({ items: pool }) }).items.length,
    10,
  )
})
test('retry offsets advance only on revisit and close on AC', () => {
  const x = { problem: 'P', day: 10 }
  assert.equal(revisits([x], 12)[0].due, 13)
  assert.equal(revisits([x, { ...x, day: 13 }], 15)[0].due, 17)
  assert.equal(revisits([x, { ...x, day: 17 }], 15)[0].due, 31)
  assert.deepEqual(revisits([x, { ...x, ok: true }], 12), [])
})
