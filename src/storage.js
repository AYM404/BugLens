import { activeKey, emptyProject, uid } from './workspace.js'
// The first release used a different storage namespace. Keep those databases
// in place so upgrades preserve profiles, retention deadlines and active tabs.
const previousNamespace = ['code', 'trace'].join('')
async function databaseName(factory) {
  if (!factory.databases) return previousNamespace
  const databases = await factory.databases().catch(() => null)
  if (!databases) return previousNamespace
  if (databases.some(({ name }) => name === 'buglens')) return 'buglens'
  return databases.some(({ name }) => name === previousNamespace)
    ? previousNamespace
    : 'buglens'
}

// Read large backups in place, even when local storage has no space for a copy.
function currentKey(key) {
  if (key === previousNamespace) return 'buglens'
  return key?.startsWith(previousNamespace + ':')
    ? 'buglens' + key.slice(previousNamespace.length)
    : key
}

function validRow(row) {
  return (
    row &&
    typeof row.id === 'string' &&
    typeof row.problem === 'string' &&
    typeof row.verdict === 'string' &&
    typeof row.date === 'string' &&
    Number.isFinite(Date.parse(row.date)) &&
    (!row.url ||
      (typeof row.url === 'string' && /^https:\/\//i.test(row.url))) &&
    [
      'notes',
      'source',
      'fixed',
      'language',
      'programmingLanguage',
      'topic',
      'contest',
      'primaryTopic',
    ].every((k) => row[k] == null || typeof row[k] === 'string') &&
    Object.entries(row).every(
      ([key, value]) =>
        value == null ||
        typeof value === 'string' ||
        typeof value === 'boolean' ||
        Number.isFinite(value) ||
        (key === 'tags' &&
          Array.isArray(value) &&
          value.every((t) => typeof t === 'string')),
    )
  )
}

async function prepareBackup(backup) {
  if (
    !Array.isArray(backup?.profiles) ||
    (backup.version !== undefined && backup.version !== 1)
  )
    throw Error('Unsupported backup')
  const keys = new Set()
  const entries = []
  for (const profile of backup.profiles) {
    if (
      !profile ||
      profile.sample ||
      !profile.key ||
      typeof profile.key !== 'string' ||
      keys.has(profile.key) ||
      typeof profile.profile !== 'string' ||
      !Array.isArray(profile.data) ||
      !profile.data.every(validRow) ||
      !profile.tasks ||
      typeof profile.tasks !== 'object' ||
      Array.isArray(profile.tasks) ||
      !Object.values(profile.tasks).every((v) => typeof v === 'boolean')
    )
      throw Error('Invalid profile')
    keys.add(profile.key)
    const { key, profile: name, data, tasks } = profile
    const value = { key, profile: name, data, tasks }
    const hash = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(JSON.stringify(value)),
    )
    entries.push({
      value,
      marker: 'import:' + Array.from(new Uint8Array(hash)).join('.'),
    })
  }
  return entries
}

export async function openWorkspace(
  factory = indexedDB,
  legacy = localStorage,
) {
  const name = await databaseName(factory)
  const db = await new Promise((resolve, reject) => {
    const req = factory.open(name, 1)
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
        ['buglens', activeKey, 'buglens:catalog', 'buglens:email'].includes(
          currentKey(k),
        ) || currentKey(k)?.startsWith('buglens:profile:'),
    )
  }
  // Keep the remembered address and catalog available under their new keys.
  for (const suffix of [':email', ':catalog']) {
    const old = previousNamespace + suffix
    const value = legacy.getItem(old)
    if (value == null || !legacy.setItem) continue
    try {
      if (legacy.getItem('buglens' + suffix) == null)
        legacy.setItem('buglens' + suffix, value)
      if (legacy.getItem('buglens' + suffix) === value) legacy.removeItem(old)
    } catch {
      // A full cache must not block access to IndexedDB.
    }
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
      const normalized = currentKey(key)
      if (
        normalized !== 'buglens' &&
        !normalized?.startsWith('buglens:profile:')
      )
        continue
      const item = JSON.parse(legacy.getItem(key))
      if (item?.sample || !Array.isArray(item?.data)) continue
      old.push({ ...emptyProject(), ...item, key: item.key || uid() })
    }
    const active =
      legacy.getItem(activeKey) || legacy.getItem(previousNamespace + ':active')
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
        version: 1,
        active: await read('meta', 'active'),
        profiles,
        expires: this.expires,
        legacy: Object.fromEntries(
          legacyKeys().map((k) => [k, legacy.getItem(k)]),
        ),
      }
    },
    async restore(backup, includeRetention = false) {
      // Validate every profile before writing. Never replay raw localStorage or sessions.
      const entries = await prepareBackup(backup)
      let added = 0,
        activate = false,
        until
      await transaction('readwrite', (profiles, meta) => {
        const generation = meta.get('epoch')
        const current = profiles.getAll()
        const keys = meta.getAllKeys()
        keys.onsuccess = () => {
          if (generation.result !== epoch) return meta.transaction.abort()
          const seen = new Set(keys.result)
          const existing = new Map(current.result.map((p) => [p.key, p]))
          let first
          for (const { value, marker } of entries) {
            if (seen.has(marker)) continue
            meta.put(true, marker)
            const original = existing.get(value.key)
            if (
              original &&
              original.profile === value.profile &&
              JSON.stringify(original.data) === JSON.stringify(value.data) &&
              JSON.stringify(original.tasks) === JSON.stringify(value.tasks)
            )
              continue
            const copy = original
              ? { ...value, key: uid(), profile: value.profile + ' (imported)' }
              : value
            profiles.add(copy, copy.key)
            meta.put(copy.profile, 'name:' + copy.key)
            if (!first || value.key === backup.active) first = copy.key
            added++
          }
          if (first && !existing.size) {
            meta.put(first, 'active')
            activate = true
            if (
              includeRetention &&
              !seen.has('expires') &&
              Number.isSafeInteger(backup.expires) &&
              backup.expires > Date.now() &&
              backup.expires <= Date.now() + 365 * 86400000
            ) {
              until = backup.expires
              meta.put(until, 'expires')
            }
          }
        }
      })
      if (until) this.expires = until
      return { added, activate }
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
