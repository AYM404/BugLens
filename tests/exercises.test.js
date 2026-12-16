import test from 'node:test'
import assert from 'node:assert/strict'
import { record, selectQuestions } from '../src/exercises.js'
test('Tests use distinct mistakes and never record the source', () => {
  const doc = { id: 'abc', lang: 'py', revision: 3, text: 'private example' }
  const failed = {
    status: 'Runtime error',
    stderr: 'IndexError: list index out of range',
  }
  let seen = record([], doc, [], failed)
  seen = record(seen, doc, [
    { title: 'Index out of range', severity: 'warning' },
  ])
  assert.equal(seen.length, 1)
  assert.equal(JSON.stringify(seen).includes('private'), false)
  assert.equal(selectQuestions([], seen)[0].category, 0)
  assert.equal(selectQuestions([], seen)[0].lang, 'py')
  assert.deepEqual(record([], doc, [], { status: 'Stopped' }), [])
  assert.deepEqual(
    selectQuestions(
      [
        { ok: true, type: 1 },
        { ok: false, type: 5 },
      ],
      [],
    ),
    [],
  )
})
test('Most frequent category first and three topics maximum', () => {
  const a = selectQuestions(
    [0, 1, 2, 3, 4, 2].map((type, i) => ({
      type,
      problem: String(i),
      ok: false,
    })),
    [],
  )
  assert.equal(a[0].category, 2)
  assert.equal(a.length, 3)
  assert.ok(a.every((x) => x.options[x.answer]))
})

test('Changed input distinguishes failures, a saved post-fix log replaces the latest failure', async () => {
  const doc = { id: 'd', lang: 'py', revision: 5 }
  const failed = { status: 'Runtime error', stderr: 'ZeroDivisionError' }
  let rows = record([], doc, [], failed)
  rows = record(rows, { ...doc, inputRevision: 1 }, [], failed)
  assert.equal(rows.length, 2)
  const { reconcile } = await import('../src/exercises.js')
  const next = reconcile(
    rows,
    { ...doc, revision: 6, fixedFrom: 5 },
    { override: 1 },
  )
  assert.equal(next.length, 1)
  assert.equal(next[0].inputRevision, 0)
})
