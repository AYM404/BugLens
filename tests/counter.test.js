import { test } from 'node:test'
import assert from 'node:assert/strict'
import { exampleInput, smaller, findMismatch } from '../src/counter.js'
test('bounded formats, shrink and comparison cap', async () => {
  const rand = () => 0
  assert.equal(exampleInput('integer', 2, 2, rand), '0')
  assert.equal(exampleInput('array', 2, 2, rand), '1\n0')
  assert.equal(exampleInput('string', 2, 2, rand), 'a')
  assert.throws(() => exampleInput('integer', 999, 0))
  assert.deepEqual(smaller('string', 'ab'), ['b', 'a'])
  const result = await findMismatch('array', ['2\n3 4'], () => ({
    actual: '1',
    expected: '0',
  }))
  assert.equal(result.input, '1\n0')
  let n = 0
  await findMismatch('integer', Array(90).fill('8'), () => {
    n++
  })
  assert.equal(n, 30)
})
