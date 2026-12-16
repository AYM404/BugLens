import { test } from 'node:test'
import assert from 'node:assert/strict'
import { IDBFactory } from 'fake-indexeddb'
import { openWorkspace } from '../src/storage.js'
import { emptyProject } from '../src/workspace.js'
function local() {
  const map = new Map([
    ['codetrace:profile:test', JSON.stringify(emptyProject('A', 'test'))],
    ['other', 'keep'],
    ['codetrace:catalog', '{}'],
  ])
  return {
    get length() {
      return map.size
    },
    key: (i) => [...map.keys()][i],
    getItem: (k) => map.get(k),
    removeItem: (k) => map.delete(k),
  }
}
test('Full erasure removes all profiles and backup keys without affecting other apps', async () => {
  const db = new IDBFactory(),
    storage = local()
  const first = await openWorkspace(db, storage),
    stale = await openWorkspace(db, storage)
  await first.storeProject(emptyProject('Second'))
  const backup = await first.exportAll()
  assert.equal(backup.profiles.length, 2)
  assert.equal(backup.legacy.other, undefined)
  await first.erase()
  assert.deepEqual(await first.listProfiles(), [])
  assert.equal(storage.length, 1)
  assert.equal(storage.getItem('other'), 'keep')
  await assert.rejects(stale.storeProject(emptyProject()))
  await assert.rejects(stale.retain(30))
})
test('A fixed retention deadline can be cancelled or expire at launch', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 0, 1) })
  const db = new IDBFactory(),
    storage = local()
  const start = await openWorkspace(db, storage)
  assert.equal(start.expires, null)
  await assert.rejects(start.retain(-10))
  await start.retain(30)
  await start.retain(0)
  t.mock.timers.tick(31 * 86400000)
  const next = await openWorkspace(db, storage)
  assert.equal((await next.listProfiles()).length, 1)
  await next.retain(90)
  t.mock.timers.tick(90 * 86400000)
  const clean = await openWorkspace(db, storage)
  assert.equal(clean.expires, null)
  assert.deepEqual(await clean.listProfiles(), [])
  assert.equal(storage.length, 1)
})
