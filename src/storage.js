import { activeKey, emptyProject, uid } from './workspace.js'
export async function openWorkspace(
  factory = indexedDB,
  legacy = localStorage,
) {
  const db = await new Promise((resolve, reject) => {
    const req = factory.open('codetrace', 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore('profiles')
      req.result.createObjectStore('meta')
    }
    req.onerror = () => reject(req.error)
    req.onsuccess = () => resolve(req.result)
  })
  function transaction(mode, work) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['profiles', 'meta'], mode)
      tx.onabort = () => reject(tx.error || Error('Storage aborted'))
      const request = work(tx.objectStore('profiles'), tx.objectStore('meta'))
      tx.oncomplete = () => resolve(request?.result)
    })
  }
  const read = (store, key) =>
    transaction('readonly', (profiles, meta) =>
      (store === 'profiles' ? profiles : meta).get(key),
    )
  const save = (profiles, meta, p) => {
    profiles.put(p, p.key)
    meta.put(p.profile, 'name:' + p.key)
  }
  if (!(await read('meta', 'migrated'))) {
    const old = []
    for (let i = 0; i < legacy.length; i++) {
      const key = legacy.key(i)
      if (key !== 'codetrace' && !key.startsWith('codetrace:profile:')) continue
      const item = JSON.parse(legacy.getItem(key))
      if (item?.sample || !Array.isArray(item?.data)) continue
      old.push({ ...emptyProject(), ...item, key: item.key || uid() })
    }
    const active = legacy.getItem(activeKey)
    await transaction('readwrite', (profiles, meta) => {
      const check = meta.get('migrated')
      check.onsuccess = () => {
        if (check.result) return
        old.forEach((p) => save(profiles, meta, p))
        if (old.length)
          meta.put(
            old.find((p) => p.key === active)?.key || old[0].key,
            'active',
          )
        meta.put(true, 'migrated')
      }
    })
  }
  return {
    async loadProject(id) {
      const key = id || (await read('meta', 'active'))
      return key ? await read('profiles', key) : emptyProject()
    },
    storeProject(p) {
      return transaction('readwrite', (profiles, meta) => {
        save(profiles, meta, p)
        meta.put(p.key, 'active')
      })
    },
    async listProfiles() {
      const entries = []
      await transaction('readonly', (_, meta) => {
        const cursor = meta.openCursor()
        cursor.onsuccess = () => {
          const c = cursor.result
          if (!c) return
          if (c.key.startsWith('name:'))
            entries.push({ key: c.key.slice(5), name: c.value })
          c.continue()
        }
      })
      return entries
    },
    close: () => db.close(),
  }
}
