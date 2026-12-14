import { test } from 'node:test'
import assert from 'node:assert/strict'
import { IDBFactory } from 'fake-indexeddb'
import { openWorkspace } from '../src/storage.js'
import { emptyProject } from '../src/workspace.js'
test('IndexedDB migrates profiles once, switches, persists tasks, preserves legacy backup', async () => {
  const db = new IDBFactory()
  const a = emptyProject('A', 'a'),
    b = emptyProject('B', 'b')
  const entries = {
    'codetrace:profile:a': JSON.stringify(a),
    'codetrace:profile:b': JSON.stringify(b),
    'codetrace:active': 'b',
  }
  const legacy = {
    length: 3,
    key: (i) => Object.keys(entries)[i],
    getItem: (k) => entries[k],
  }
  let store = await openWorkspace(db, legacy)
  assert.equal((await store.loadProject()).key, 'b')
  assert.equal((await store.listProfiles()).length, 2)
  await store.storeProject({ ...a, tasks: { one: true } })
  store.close()
  store = await openWorkspace(db, legacy)
  assert.equal((await store.loadProject()).tasks.one, true)
  assert.equal((await store.loadProject('b')).profile, 'B')
  await assert.rejects(store.storeProject({ ...a, tasks: () => {} }))
  store.close()
})
test('legacy demo data is excluded', async () => {
  const store = await openWorkspace(new IDBFactory(), {
    length: 1,
    key: () => 'codetrace',
    getItem: () => JSON.stringify({ sample: true, data: [1] }),
  })
  assert.deepEqual((await store.loadProject()).data, [])
  store.close()
})
