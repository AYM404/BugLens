import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dna } from '../src/dna.jsx'
import { insights, prepare } from '../src/analytics.jsx'
import { demo } from '../src/data.js'
test('DNA excludes raw solutions, annotations, titles and identifying contest fields', () => {
  const rows = prepare(
    demo().map((x) => ({
      ...x,
      source: 'privateCode',
      notes: x.notes + ' privateNote',
      problem: x.problem + ' privateID',
    })),
  )
  const output = dna(rows, insights(rows), true).join(' ')
  assert.doesNotMatch(output, /private/)
  assert.match(output, /preview/)
  assert.match(output, /Mistake DNA/)
})
