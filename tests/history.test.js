import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadHistory, statusMethod, pace } from '../src/codeforces.js'
test('proxy validates offsets and enforces the 25k cap', async () => {
  assert.throws(() => statusMethod('abc', 25001))
  assert.throws(() => statusMethod('abc', -1))
  assert.match(statusMethod('abc', 501), /from=501&count=500/)
  const calls = []
  const payload = await loadHistory(
    'abc',
    new AbortController().signal,
    () => {},
    false,
    async (path) => {
      if (path.startsWith('./api/rating')) return []
      calls.push(path)
      return {
        status: Array.from({ length: 500 }, (_, i) => ({
          id: 500 * calls.length + i,
        })),
        contests: [],
      }
    },
  )
  assert.equal(calls.length, 50)
  assert.equal(payload.status.length, 25000)
  assert.match(calls.at(-1), /from=24501/)
})
test('outgoing requests are serialized and cancellation interrupts a waiting page', async () => {
  const request = pace(),
    controller = new AbortController(),
    times = []
  const call = () => times.push(Date.now())
  await request(call)
  const pending = request(call, controller.signal)
  controller.abort()
  await assert.rejects(pending)
  await request(call)
  assert.equal(times.length, 2)
  assert.ok(times[1] - times[0] >= 2000)
})
