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
    'buglens:profile:a': JSON.stringify(a),
    'buglens:profile:b': JSON.stringify(b),
    'buglens:active': 'b',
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
    key: () => 'buglens',
    getItem: () => JSON.stringify({ sample: true, data: [1] }),
  })
  assert.deepEqual((await store.loadProject()).data, [])
  store.close()
})

test('Fresh installs use BugLens and upgrades preserve previous local history', async () => {
  const db = new IDBFactory()
  const fresh = await openWorkspace(db, { length: 0, getItem: () => null })
  assert.equal((await db.databases())[0].name, 'buglens')
  fresh.close()
  const older = new IDBFactory()
  const original = older.databases.bind(older)
  older.databases = undefined
  const first = await openWorkspace(older, { length: 0, getItem: () => null })
  await first.storeProject(emptyProject('Existing workspace', 'prior'))
  first.close()
  older.databases = original
  const prefix = (await original())[0].name
  const data = new Map([
    [prefix + ':email', 'saved'],
    ['other:email', 'external'],
  ])
  const reopened = await openWorkspace(older, {
    get length() {
      return data.size
    },
    key: (i) => [...data.keys()][i],
    getItem: (k) => data.get(k),
    setItem: (k, v) => data.set(k, v),
    removeItem: (k) => data.delete(k),
  })
  assert.equal((await reopened.loadProject()).profile, 'Existing workspace')
  assert.equal(data.get('buglens:email'), 'saved')
  assert.equal(data.get('other:email'), 'external')
  reopened.close()
})

const isolated = () =>
  openWorkspace(new IDBFactory(), { length: 0, getItem: () => null })
const practice = {
  ...emptyProject('Saved', 'saved'),
  tasks: { review: true },
  data: [
    {
      id: 'attempt',
      problem: 'Loops',
      verdict: 'WA',
      date: '2026-01-01',
      source: 'i<=n',
      fixed: 'i<n',
      notes: 'edge',
      tags: ['loops'],
    },
  ],
}

test('Cross-origin restore keeps saved code, active profile and opt-in retention, skipping replays', async () => {
  const source = await isolated(),
    target = await isolated()
  await source.storeProject(emptyProject('Other', 'other'))
  await source.storeProject(practice)
  const expires = await source.retain(30)
  const backup = JSON.parse(JSON.stringify(await source.exportAll()))
  assert.deepEqual(await target.restore(backup, true), {
    added: 2,
    activate: true,
  })
  assert.deepEqual(await target.loadProject(), practice)
  assert.equal(target.expires, expires)
  await target.storeProject({ ...practice, profile: 'Edited' })
  assert.equal((await target.restore(backup)).added, 0)
  assert.equal((await target.loadProject()).profile, 'Edited')
  assert.equal((await source.loadProject()).profile, 'Saved')
})
test('A colliding legacy backup creates a separate copy once without changing the active workspace', async () => {
  const store = await isolated()
  const original = emptyProject('Original', 'saved')
  await store.storeProject(original)
  const backup = {
    profiles: [practice],
    expires: Date.now() + 50000,
    legacy: { untrusted: 'ignore' },
  }
  const results = await Promise.all([
    store.restore(backup, true),
    store.restore(backup, true),
  ])
  assert.equal(results[0].added + results[1].added, 1)
  assert.equal(store.expires, null)
  assert.deepEqual(await store.loadProject(), original)
  const profiles = await store.listProfiles()
  assert.equal(profiles.length, 2)
  assert.deepEqual(
    (await store.loadProject(profiles.find((p) => p.key !== 'saved').key)).data,
    practice.data,
  )
})
test('Reject a whole invalid backup before adding any profiles', async () => {
  const store = await isolated()
  for (const backup of [
    { version: 99, profiles: [] },
    { profiles: [practice, practice] },
    {
      profiles: [
        practice,
        {
          ...practice,
          key: 'bad',
          data: [{ ...practice.data[0], url: 'javascript:void(0)' }],
        },
      ],
    },
  ])
    await assert.rejects(store.restore(backup))
  assert.deepEqual(await store.listProfiles(), [])
})
