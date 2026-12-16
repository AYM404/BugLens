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
  // Only remove BugLens keys. Other applications may share this origin.
  function legacyKeys() {
    return Array.from({ length: legacy.length }, (_, i) =>
      legacy.key(i),
    ).filter(
      (k) =>
        [
          'codetrace',
          activeKey,
          'codetrace:catalog',
          'codetrace:email',
        ].includes(k) || k?.startsWith('codetrace:profile:'),
    )
  }
  let epoch = await read('meta', 'epoch')
  async function erase() {
    for (const k of legacyKeys()) legacy.removeItem(k)
    const next = uid()
    await transaction('readwrite', (profiles, meta) => {
      profiles.clear()
      meta.clear()
      meta.put(true, 'migrated')
      meta.put(next, 'epoch')
    })
    epoch = next
  }
  const expires = await read('meta', 'expires')
  if (expires && expires <= Date.now()) await erase()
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
    erase,
    expires: expires > Date.now() ? expires : null,
    async exportAll() {
      const profiles = await transaction('readonly', (profiles) =>
        profiles.getAll(),
      )
      return {
        profiles,
        expires: this.expires,
        legacy: Object.fromEntries(
          legacyKeys().map((k) => [k, legacy.getItem(k)]),
        ),
      }
    },
    async retain(days) {
      if (![0, 30, 90, 365].includes(days))
        throw Error('Invalid retention period')
      const until = days ? Date.now() + days * 86400000 : null
      await transaction('readwrite', (_, meta) => {
        const check = meta.get('epoch')
        check.onsuccess = () => {
          if (check.result !== epoch) return meta.transaction.abort()
          if (until) meta.put(until, 'expires')
          else meta.delete('expires')
        }
      })
      this.expires = until
      return until
    },
    async loadProject(id) {
      const key = id || (await read('meta', 'active'))
      return key ? await read('profiles', key) : emptyProject()
    },
    storeProject(p) {
      return transaction('readwrite', (profiles, meta) => {
        // Reject delayed saves from another tab after a full erasure.
        const check = meta.get('epoch')
        check.onsuccess = () => {
          if (check.result !== epoch) return meta.transaction.abort()
          try {
            save(profiles, meta, p)
            meta.put(p.key, 'active')
          } catch {
            meta.transaction.abort()
          }
        }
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
