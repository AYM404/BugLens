import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  loadProject,
  emptyProject,
  storeProject,
  listProfiles,
  mergeHistory,
} from '../src/workspace.js'
function browser() {
  const map = new Map()
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
    key: (i) => Array.from(map.keys())[i],
    get length() {
      return map.size
    },
  }
}
const row = {
  id: 'file-0',
  date: '2026-11-01',
  problem: 'P',
  contest: 'A',
  verdict: 'WA',
}
test('New visitors and legacy demos start at zero', () => {
  const store = browser()
  assert.deepEqual(loadProject(store).data, [])
  store.setItem(
    'codetrace',
    JSON.stringify({ sample: true, data: [row], tasks: { test: true } }),
  )
  const x = loadProject(store)
  assert.equal(store.getItem('codetrace'), null)
  assert.equal(x.data.length, 0)
  assert.deepEqual(x.tasks, {})
})
test('Previously imported real records survive the upgrade and reload', () => {
  const store = browser()
  store.setItem(
    'codetrace',
    JSON.stringify({ profile: 'Alice', data: [row], tasks: { one: true } }),
  )
  const a = loadProject(store)
  assert.deepEqual(a.data, [row])
  assert.deepEqual(loadProject(store), a)
})
test('Separate profiles retain only their own progress, including after a reset', () => {
  const store = browser(),
    other = browser()
  const a = mergeHistory(emptyProject('Alice'), { data: [row] })
  storeProject(a, store)
  assert.equal(loadProject(other).data.length, 0)
  const b = emptyProject('Bob')
  storeProject(b, store)
  assert.equal(listProfiles(store).length, 2)
  assert.equal(loadProject(store).data.length, 0)
  assert.deepEqual(loadProject(store, a.key), a)
  storeProject({ ...b, tasks: { two: true } }, store)
  storeProject(emptyProject(a.profile, a.key), store)
  assert.equal(loadProject(store, a.key).data.length, 0)
  assert.deepEqual(loadProject(store, b.key).tasks, { two: true })
})
test('Overlapping imports keep notes and real retries without re-counting', () => {
  const start = mergeHistory(emptyProject(), { data: [row, row] })
  start.data[0].notes = 'off-by-one'
  const all = mergeHistory(start, {
    data: [row, row, { ...row, verdict: 'AC' }],
  })
  assert.equal(all.data.length, 3)
  assert.equal(all.data[0].notes, 'off-by-one')
  assert.equal(new Set(all.data.map((x) => x.id)).size, 3)
})
